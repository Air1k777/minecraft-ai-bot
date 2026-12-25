import { normalizeUuid } from '../config.js'
import {
  configureConservativeMovements,
  followPlayer,
  jumpOnce,
  lookAtPlayer,
  stopMovement
} from './movement.js'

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

/**
 * Tracks the small Phase 1 action state and prevents overlapping movement.
 *
 * @param {{
 *   bot: import('mineflayer').Bot,
 *   logger: { action: Function, warn: Function, info: Function },
 *   chat: { send: Function },
 *   timers?: { setTimeout: typeof setTimeout, clearTimeout: typeof clearTimeout },
 *   configureMovements?: typeof configureConservativeMovements
 * }} options
 */
export function createActionManager (options) {
  const timers = options.timers ?? { setTimeout, clearTimeout }
  const configureMovements = options.configureMovements ?? configureConservativeMovements
  let state = 'disconnected'
  let currentAction = 'none'
  let followTargetUuid = null
  let cancelJump = null
  let jumpIdleTimer = null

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

  function setIdle () {
    clearJump()
    stopMovement(options.bot)
    followTargetUuid = null
    currentAction = 'none'
    if (state !== 'disconnected') {
      state = 'idle'
    }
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
    markSpawned () {
      configureMovements(options.bot)
      state = 'idle'
      currentAction = 'none'
      followTargetUuid = null
    },
    markDisconnected () {
      clearJump()
      followTargetUuid = null
      currentAction = 'none'
      state = 'disconnected'
    },
    stop (reason = 'stop') {
      const wasActive = currentAction !== 'none' || state === 'following'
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
      const started = followPlayer(options.bot, player)
      if (!started) {
        options.chat.send('I cannot see you right now.')
        return false
      }

      state = 'following'
      currentAction = 'follow'
      followTargetUuid = player.uuid
      options.logger.action(`Following ${player.username}`)
      options.chat.send('I am following you.')
      return true
    },
    handleTargetLost (uuid) {
      if (state !== 'following' || !followTargetUuid) {
        return false
      }
      if (uuid && !sameUuid(uuid, followTargetUuid)) {
        return false
      }

      options.logger.warn('Target is no longer available')
      this.stop('target_lost')
      options.chat.send('I stopped following because I can no longer see you.')
      return true
    }
  }
}
