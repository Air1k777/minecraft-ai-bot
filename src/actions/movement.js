import { configureConservativeMovements } from '../navigation/movements.js'

export { configureConservativeMovements }
export const FOLLOW_RANGE = 2.5
export const COME_RANGE = 2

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
