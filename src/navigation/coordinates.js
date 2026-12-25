const WORLD_XZ_LIMIT = 30000000

/**
 * Parses a signed integer coordinate from untrusted chat text.
 * @param {unknown} value
 * @returns {number | null}
 */
export function parseCoordinate (value) {
  if (typeof value !== 'string' || !/^-?\d+$/.test(value.trim())) {
    return null
  }
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || !Number.isFinite(parsed)) {
    return null
  }
  return parsed
}

export function isValidWorldXZ (value) {
  return Number.isInteger(value) && value >= -WORLD_XZ_LIMIT && value <= WORLD_XZ_LIMIT
}

export function dimensionYBounds (bot) {
  const minY = Number.isFinite(bot?.game?.minY) ? bot.game.minY : -64
  const height = Number.isFinite(bot?.game?.height) ? bot.game.height : 384
  return { minY, maxY: minY + height - 1 }
}

const UNSAFE_DESTINATION_BLOCKS = new Set([
  'lava',
  'fire',
  'soul_fire',
  'cactus',
  'magma_block',
  'powder_snow',
  'sweet_berry_bush'
])

/**
 * Rejects destinations that are unloaded or known to be dangerous.
 *
 * @param {object} bot
 * @param {{ x: number, y: number, z: number }} target
 */
export function inspectDestination (bot, target) {
  if (typeof bot?.blockAt !== 'function') {
    return { ok: false, reason: 'world_unavailable' }
  }

  const feet = bot.blockAt({ x: target.x, y: target.y, z: target.z })
  const head = bot.blockAt({ x: target.x, y: target.y + 1, z: target.z })
  const below = bot.blockAt({ x: target.x, y: target.y - 1, z: target.z })
  if (!feet || !head || !below) {
    return { ok: false, reason: 'unloaded' }
  }
  if (UNSAFE_DESTINATION_BLOCKS.has(feet.name) || UNSAFE_DESTINATION_BLOCKS.has(head.name) || UNSAFE_DESTINATION_BLOCKS.has(below.name)) {
    return { ok: false, reason: 'unsafe' }
  }
  return { ok: true }
}
