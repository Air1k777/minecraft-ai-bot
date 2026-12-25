import pathfinderPkg from 'mineflayer-pathfinder'

const { Movements, goals } = pathfinderPkg

export const FOLLOW_RANGE = 2

/**
 * Applies conservative Pathfinder movement settings verified against
 * mineflayer-pathfinder 2.4.5. Empty scaffolding and disabled digging prevent
 * world modification. Parkour and 1x1 towers stay disabled.
 *
 * @param {import('mineflayer').Bot} bot
 */
export function configureConservativeMovements (bot) {
  const movements = new Movements(bot)
  movements.canDig = false
  movements.allow1by1towers = false
  movements.allowParkour = false
  movements.allowSprinting = false
  movements.canOpenDoors = false
  movements.scafoldingBlocks = []
  movements.maxDropDown = 3
  movements.infiniteLiquidDropdownDistance = false
  bot.pathfinder.setMovements(movements)
}

/**
 * Clears Pathfinder goals and all movement control states.
 * @param {import('mineflayer').Bot} bot
 */
export function stopMovement (bot) {
  if (bot.pathfinder) {
    bot.pathfinder.setGoal(null)
  }
  if (typeof bot.clearControlStates === 'function') {
    bot.clearControlStates()
  }
}

/**
 * Performs one jump and always releases the jump control.
 *
 * @param {import('mineflayer').Bot} bot
 * @param {{ setTimeout: typeof setTimeout, clearTimeout: typeof clearTimeout }} timers
 * @returns {() => void} cancel function
 */
export function jumpOnce (bot, timers = { setTimeout, clearTimeout }) {
  bot.setControlState('jump', true)
  const timer = timers.setTimeout(() => {
    bot.setControlState('jump', false)
  }, 350)

  return () => {
    timers.clearTimeout(timer)
    bot.setControlState('jump', false)
  }
}

/**
 * Looks at a visible player entity.
 *
 * @param {import('mineflayer').Bot} bot
 * @param {{ entity?: { position: { offset: Function }, height?: number } | null }} player
 * @returns {Promise<boolean>}
 */
export async function lookAtPlayer (bot, player) {
  if (!player?.entity) {
    return false
  }

  const height = player.entity.height ?? 1.6
  await bot.lookAt(player.entity.position.offset(0, height, 0), true)
  return true
}

/**
 * Starts a dynamic follow goal for a visible player entity.
 *
 * @param {import('mineflayer').Bot} bot
 * @param {{ entity?: object | null }} player
 * @returns {boolean}
 */
export function followPlayer (bot, player) {
  if (!player?.entity) {
    return false
  }

  bot.pathfinder.setGoal(new goals.GoalFollow(player.entity, FOLLOW_RANGE), true)
  return true
}
