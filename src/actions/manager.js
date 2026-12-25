import pathfinderPkg from 'mineflayer-pathfinder'
import { normalizeUuid } from '../config.js'
import { distanceBetween } from '../observations/names.js'
import { inspectDestination } from '../navigation/coordinates.js'
import { createRecoveryWatchdog } from '../navigation/recovery.js'
import {
  COME_RANGE,
  FOLLOW_RANGE,
  configureConservativeMovements,
  jumpOnce,
  lookAtPlayer,
  stopMovement
} from './movement.js'

const { goals } = pathfinderPkg

function sameUuid (left, right) {
  if (!left || !right) {
    return false
  }
  try {
    return normalizeUuid(left) === normalizeUuid(right)
  } catch {
    return false
  }
}

function flooredPosition (position) {
  if (!position) {
    return null
  }
  return {
    x: Math.floor(position.x),
    y: Math.floor(position.y),
    z: Math.floor(position.z)
  }
}

/**
 * Tracks action state, one navigation objective, and bounded recovery.
 *
 * @param {{
 *   bot: import('mineflayer').Bot,
 *   logger: { action: Function, warn: Function, info: Function, debug?: Function, navigation?: Function },
 *   chat: { send: Function },
 *   config?: {
 *     navigationMaxDistance?: number,
 *     navigationTimeoutMs?: number,
 *     navigationStuckTimeoutMs?: number,
 *     navigationMaxRetries?: number
 *   },
 *   timers?: { setTimeout: typeof setTimeout, clearTimeout: typeof clearTimeout, setInterval: typeof setInterval, clearInterval: typeof clearInterval },
 *   now?: () => number,
 *   configureMovements?: typeof configureConservativeMovements
 * }} options
 */
export function createActionManager (options) {
  const timers = options.timers ?? { setTimeout, clearTimeout, setInterval, clearInterval }
  const now = options.now ?? (() => Date.now())
  const configureMovements = options.configureMovements ?? configureConservativeMovements
  const maxDistance = options.config?.navigationMaxDistance ?? 64
  const timeoutMs = options.config?.navigationTimeoutMs ?? 60000
  const watchdog = createRecoveryWatchdog({
    now,
    stuckTimeoutMs: options.config?.navigationStuckTimeoutMs ?? 5000,
    maxRetries: options.config?.navigationMaxRetries ?? 3
  })

  let state = 'disconnected'
  let currentAction = 'none'
  let followTargetUuid = null
  let cancelJump = null
  let jumpIdleTimer = null
  let watchdogTimer = null
  let navigationTimeout = null
  let generation = 0
  let objective = null
  let listenersBound = false

  function logNavigation (message) {
    options.logger.navigation?.(message)
  }

  function clearJump () {
    if (cancelJump) {
      cancelJump()
      cancelJump = null
    }
    if (jumpIdleTimer) {
      timers.clearTimeout(jumpIdleTimer)
      jumpIdleTimer = null
    }
  }

  function clearNavigationTimers () {
    if (watchdogTimer) {
      timers.clearInterval(watchdogTimer)
      watchdogTimer = null
    }
    if (navigationTimeout) {
      timers.clearTimeout(navigationTimeout)
      navigationTimeout = null
    }
  }

  function setIdle () {
    generation += 1
    clearJump()
    clearNavigationTimers()
    stopMovement(options.bot)
    followTargetUuid = null
    objective = null
    currentAction = 'none'
    if (state !== 'disconnected') {
      state = 'idle'
    }
  }

  function currentPosition () {
    return options.bot.entity?.position ?? null
  }

  function withinRange (target, range) {
    const distance = distanceBetween(currentPosition(), target)
    return distance != null && distance <= range
  }

  function bindListeners () {
    if (listenersBound || typeof options.bot.on !== 'function') {
      return
    }
    listenersBound = true
    options.bot.on('path_update', onPathUpdate)
    options.bot.on('goal_reached', onGoalReached)
    options.bot.on('path_reset', onPathReset)
  }

  function unbindListeners () {
    if (!listenersBound || typeof options.bot.removeListener !== 'function') {
      listenersBound = false
      return
    }
    options.bot.removeListener('path_update', onPathUpdate)
    options.bot.removeListener('goal_reached', onGoalReached)
    options.bot.removeListener('path_reset', onPathReset)
    listenersBound = false
  }

  function failNavigation (message, reason) {
    const token = generation
    setIdle()
    if (token) {
      options.chat.send(message)
      logNavigation(reason)
    }
  }

  function applyObjectiveGoal () {
    if (!objective) {
      return false
    }
    if (objective.type === 'follow') {
      if (!objective.entity) {
        return false
      }
      options.bot.pathfinder.setGoal(new goals.GoalFollow(objective.entity, FOLLOW_RANGE), true)
      return true
    }
    options.bot.pathfinder.setGoal(new goals.GoalNear(objective.x, objective.y, objective.z, objective.range), false)
    return true
  }

  function startWatchdog (token) {
    clearNavigationTimers()
    watchdog.reset(currentPosition())
    watchdogTimer = timers.setInterval(() => {
      if (token !== generation || !objective) {
        return
      }
      tickWatchdog(token)
    }, 1000)

    if (objective.type !== 'follow') {
      navigationTimeout = timers.setTimeout(() => {
        if (token !== generation) {
          return
        }
        failNavigation("I can't find a safe path there.", 'Navigation timed out')
      }, timeoutMs)
    }
  }

  function tickWatchdog (token) {
    if (token !== generation || !objective) {
      return
    }

    if (objective.type === 'follow') {
      if (!objective.entity?.position) {
        failNavigation('I stopped following because I can no longer see you.', 'Follow target lost')
        return
      }
      if (withinRange(objective.entity.position, FOLLOW_RANGE + 0.5)) {
        watchdog.check({ position: currentPosition(), waiting: true })
        return
      }
    } else if (withinRange(objective, objective.range + 0.5)) {
      finishArrival(token)
      return
    }

    const result = watchdog.check({
      position: currentPosition(),
      moving: options.bot.pathfinder?.isMoving?.() === true
    })

    if (result === 'cooldown') {
      return
    }

    if (result === 'stuck') {
      state = 'recovering'
      currentAction = 'recover'
      logNavigation(`Stuck, retry ${watchdog.getRetries()}/${options.config?.navigationMaxRetries ?? 3}`)
      options.logger.debug?.(`Navigation recovery for ${objective.type}`)
      if (typeof options.bot.clearControlStates === 'function') {
        options.bot.clearControlStates()
      }
      applyObjectiveGoal()
      state = objective.type === 'follow' ? 'following' : 'navigating'
      currentAction = objective.type
      return
    }

    if (result === 'exhausted') {
      failNavigation(
        objective.type === 'follow' ? "I can't find a safe path to you." : "I can't find a safe path there.",
        'No safe route available'
      )
    }
  }

  function finishArrival (token) {
    if (token !== generation || !objective || objective.type === 'follow') {
      return
    }
    if (!withinRange(objective, objective.range + 0.75)) {
      return
    }
    const arrivedMessage = objective.type === 'come' ? 'I am here.' : 'I reached that position.'
    setIdle()
    options.chat.send(arrivedMessage)
    logNavigation('Destination reached')
  }

  function onPathUpdate (results) {
    if (!objective || !results) {
      return
    }
    options.logger.debug?.(`Path status ${results.status ?? 'unknown'} nodes ${results.path?.length ?? 0}`)
    if (results.status === 'noPath' || (results.status === 'timeout' && (results.path?.length ?? 0) === 0)) {
      tickWatchdog(generation)
    }
  }

  function onGoalReached () {
    finishArrival(generation)
  }

  function onPathReset (reason) {
    options.logger.debug?.(`Path reset: ${reason}`)
  }

  function beginObjective (nextObjective) {
    bindListeners()
    generation += 1
    const token = generation
    objective = nextObjective
    followTargetUuid = nextObjective.uuid ?? null
    state = nextObjective.type === 'follow' ? 'following' : 'navigating'
    currentAction = nextObjective.type
    applyObjectiveGoal()
    startWatchdog(token)
    logNavigation('Finding a route')
    return token
  }

  return {
    getState () {
      return state
    },
    getCurrentAction () {
      return currentAction
    },
    getFollowTargetUuid () {
      return followTargetUuid
    },
    getGeneration () {
      return generation
    },
    markSpawned () {
      configureMovements(options.bot, { searchRadius: maxDistance })
      bindListeners()
      clearNavigationTimers()
      state = 'idle'
      currentAction = 'none'
      followTargetUuid = null
      objective = null
    },
    markDisconnected () {
      generation += 1
      clearJump()
      clearNavigationTimers()
      unbindListeners()
      followTargetUuid = null
      objective = null
      currentAction = 'none'
      state = 'disconnected'
    },
    stop (reason = 'stop') {
      const wasActive = currentAction !== 'none' || state === 'following' || state === 'navigating' || state === 'recovering'
      setIdle()
      if (wasActive) {
        options.logger.action(`Stopped (${reason})`)
      }
      return wasActive
    },
    async jump () {
      if (state === 'disconnected') {
        return false
      }
      this.stop('replaced_by_jump')
      currentAction = 'jump'
      options.logger.action('Jump')
      cancelJump = jumpOnce(options.bot, timers)
      const release = cancelJump
      jumpIdleTimer = timers.setTimeout(() => {
        if (cancelJump === release) {
          cancelJump = null
          jumpIdleTimer = null
          currentAction = 'none'
        }
      }, 400)
      return true
    },
    async look (player) {
      if (state === 'disconnected') {
        return false
      }
      this.stop('replaced_by_look')
      currentAction = 'look'
      const looked = await lookAtPlayer(options.bot, player)
      currentAction = 'none'
      if (!looked) {
        options.logger.warn('Target is no longer available')
        options.chat.send('I cannot see you right now.')
        return false
      }
      options.logger.action(`Looking at ${player.username}`)
      return true
    },
    follow (player) {
      if (state === 'disconnected') {
        return false
      }

      if (state === 'following' && sameUuid(followTargetUuid, player.uuid)) {
        options.chat.send('I am already following you.')
        return true
      }

      if (!player?.entity) {
        options.logger.warn('Target is no longer available')
        options.chat.send('I cannot see you right now.')
        return false
      }

      this.stop('replaced_by_follow')
      beginObjective({
        type: 'follow',
        uuid: player.uuid,
        entity: player.entity
      })
      options.logger.action('Following owner')
      options.chat.send('I am following you.')
      return true
    },
    come (player) {
      if (state === 'disconnected') {
        return false
      }
      if (!player?.entity?.position) {
        options.chat.send('I cannot see you right now.')
        return false
      }

      const target = flooredPosition(player.entity.position)
      const distance = distanceBetween(currentPosition(), player.entity.position)
      if (distance != null && distance > maxDistance) {
        options.chat.send('You are too far away for me to come safely.')
        return false
      }
      if (distance != null && distance <= COME_RANGE) {
        this.stop('already_near')
        options.chat.send('I am already near you.')
        return true
      }

      this.stop('replaced_by_come')
      beginObjective({
        type: 'come',
        uuid: player.uuid,
        x: target.x,
        y: target.y,
        z: target.z,
        range: COME_RANGE
      })
      options.logger.action('Coming to owner')
      options.chat.send('Coming.')
      return true
    },
    goto (target) {
      if (state === 'disconnected') {
        return false
      }

      const origin = currentPosition()
      const distance = distanceBetween(origin, target)
      if (distance == null) {
        options.chat.send('I cannot read my position right now.')
        return false
      }
      if (distance > maxDistance) {
        options.chat.send('That position is too far away.')
        return false
      }

      const inspection = inspectDestination(options.bot, target)
      if (!inspection.ok) {
        options.chat.send(inspection.reason === 'unsafe'
          ? 'That destination is not safe.'
          : 'I cannot confirm that destination is safe.')
        return false
      }
      if (distance <= 1.5) {
        this.stop('already_there')
        options.chat.send('I am already there.')
        return true
      }

      this.stop('replaced_by_goto')
      beginObjective({
        type: 'goto',
        x: target.x,
        y: target.y,
        z: target.z,
        range: 1
      })
      options.logger.action('Navigating to coordinates')
      options.chat.send('Moving.')
      return true
    },
    handleTargetLost (uuid) {
      if (!objective || (objective.type !== 'follow' && objective.type !== 'come')) {
        return false
      }
      if (uuid && followTargetUuid && !sameUuid(uuid, followTargetUuid)) {
        return false
      }

      const wasFollow = objective.type === 'follow'
      this.stop('target_lost')
      options.logger.warn('Target is no longer available')
      options.chat.send(wasFollow
        ? 'I stopped following because I can no longer see you.'
        : 'I stopped because I can no longer see you.')
      return true
    },
    tickWatchdog () {
      tickWatchdog(generation)
    }
  }
}
