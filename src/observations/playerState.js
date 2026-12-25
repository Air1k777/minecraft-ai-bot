function dimensionLabel (dimension) {
  if (dimension === 'the_nether' || dimension === 'minecraft:the_nether') {
    return 'Nether'
  }
  if (dimension === 'the_end' || dimension === 'minecraft:the_end') {
    return 'End'
  }
  if (dimension === 'overworld' || dimension === 'minecraft:overworld') {
    return 'Overworld'
  }
  return typeof dimension === 'string' && dimension ? dimension.replace('minecraft:', '') : 'unknown'
}

/**
 * Reads reliable bot state for status and location reports.
 *
 * @param {object} bot
 * @param {{ getCurrentAction?: Function, getState?: Function }} [actions]
 */
export function observePlayerState (bot, actions = {}) {
  const position = bot?.entity?.position
  const hasPosition = position && Number.isFinite(position.x) && Number.isFinite(position.y) && Number.isFinite(position.z)

  return {
    ok: true,
    health: Number.isFinite(bot?.health) ? bot.health : null,
    food: Number.isFinite(bot?.food) ? bot.food : null,
    currentAction: actions.getCurrentAction?.() ?? 'none',
    navigationState: actions.getState?.() ?? 'unknown',
    dimension: dimensionLabel(bot?.game?.dimension),
    onGround: typeof bot?.entity?.onGround === 'boolean' ? bot.entity.onGround : null,
    inWater: typeof bot?.entity?.isInWater === 'boolean' ? bot.entity.isInWater : null,
    navigating: ['following', 'navigating', 'recovering'].includes(actions.getState?.()),
    position: hasPosition
      ? {
          x: Math.floor(position.x),
          y: Math.floor(position.y),
          z: Math.floor(position.z)
        }
      : null
  }
}

export { dimensionLabel }
