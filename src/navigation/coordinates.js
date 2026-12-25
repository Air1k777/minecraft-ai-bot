import { asVec3 } from '../minecraft/positions.js'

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
  'sweet_berry_bush',
  'campfire',
  'soul_campfire',
  'wither_rose'
])

const LIQUID_BLOCKS = new Set([
  'water',
  'lava',
  'bubble_column'
])

function collisionShapes (block) {
  if (!Array.isArray(block?.shapes)) {
    return null
  }
  return block.shapes.filter((shape) => Array.isArray(shape) && shape.length >= 6)
}

function shapeArea (shape) {
  return Math.max(0, shape[3] - shape[0]) * Math.max(0, shape[5] - shape[2])
}

function isHazardOrLiquid (block) {
  return UNSAFE_DESTINATION_BLOCKS.has(block.name) || LIQUID_BLOCKS.has(block.name)
}

function collisionUnknown (block) {
  return block.boundingBox !== 'empty' && block.boundingBox !== 'block' && collisionShapes(block) == null
}

function maxShapeY (shapes) {
  return shapes.reduce((highest, shape) => Math.max(highest, shape[4]), 0)
}

function hasWalkableStep (shapes) {
  return shapes.some((shape) => shape[4] <= 0.55 && shapeArea(shape) >= 0.45)
}

/**
 * Feet may occupy air or a conservative partial surface such as a bottom slab
 * or the lower step of stairs. Full cubes, fences, doors, and liquids are rejected.
 *
 * @param {object} block
 * @returns {'ok' | 'unsafe' | 'unknown'}
 */
function feetOccupancy (block) {
  if (isHazardOrLiquid(block)) {
    return 'unsafe'
  }
  if (collisionUnknown(block)) {
    return 'unknown'
  }

  const shapes = collisionShapes(block)
  if (block.boundingBox === 'empty' || (shapes && shapes.length === 0)) {
    return 'ok'
  }
  if (!shapes) {
    return block.boundingBox === 'block' ? 'unsafe' : 'unknown'
  }
  if (maxShapeY(shapes) > 1.01) {
    return 'unsafe'
  }
  if (maxShapeY(shapes) <= 0.55) {
    return 'ok'
  }
  if (typeof block.name === 'string' && block.name.endsWith('_stairs') && hasWalkableStep(shapes)) {
    return 'ok'
  }
  return 'unsafe'
}

/**
 * The head block must be free of collision and hazards.
 *
 * @param {object} block
 * @returns {'ok' | 'unsafe' | 'unknown'}
 */
function headOccupancy (block) {
  if (isHazardOrLiquid(block)) {
    return 'unsafe'
  }
  if (collisionUnknown(block)) {
    return 'unknown'
  }

  const shapes = collisionShapes(block)
  if (block.boundingBox === 'empty' || (shapes && shapes.length === 0)) {
    return 'ok'
  }
  if (!shapes) {
    return block.boundingBox === 'block' ? 'unsafe' : 'unknown'
  }
  return shapes.length === 0 ? 'ok' : 'unsafe'
}

/**
 * Supporting terrain must provide a wide enough collision surface.
 * Air, liquids, fences, and unknown blocks are not treated as support.
 *
 * @param {object} block
 * @returns {'ok' | 'unsafe' | 'unknown'}
 */
function supportingTerrain (block) {
  if (isHazardOrLiquid(block)) {
    return 'unsafe'
  }
  if (collisionUnknown(block)) {
    return 'unknown'
  }

  const shapes = collisionShapes(block)
  if (!shapes) {
    if (block.boundingBox === 'block') {
      return 'ok'
    }
    if (block.boundingBox === 'empty') {
      return 'unsafe'
    }
    return 'unknown'
  }

  const supported = shapes.some((shape) => shape[4] >= 0.5 && shapeArea(shape) >= 0.45)
  return supported ? 'ok' : 'unsafe'
}

function readBlock (bot, position) {
  const vec = asVec3(position)
  if (!vec || typeof bot?.blockAt !== 'function') {
    return null
  }
  return bot.blockAt(vec)
}

/**
 * Rejects destinations that are unloaded, unknown, unsupported, or unsafe to stand in.
 *
 * @param {object} bot
 * @param {{ x: number, y: number, z: number }} target
 */
export function inspectDestination (bot, target) {
  if (typeof bot?.blockAt !== 'function') {
    return { ok: false, reason: 'world_unavailable' }
  }

  const feetPos = asVec3(target)
  if (!feetPos) {
    return { ok: false, reason: 'unloaded' }
  }

  const bounds = dimensionYBounds(bot)
  if (feetPos.y < bounds.minY || feetPos.y + 1 > bounds.maxY || feetPos.y - 1 < bounds.minY) {
    return { ok: false, reason: 'unsafe' }
  }

  const feet = readBlock(bot, feetPos)
  const head = readBlock(bot, feetPos.offset(0, 1, 0))
  const below = readBlock(bot, feetPos.offset(0, -1, 0))
  if (!feet || !head || !below) {
    return { ok: false, reason: 'unloaded' }
  }

  const checks = [feetOccupancy(feet), headOccupancy(head), supportingTerrain(below)]
  if (checks.includes('unknown')) {
    return { ok: false, reason: 'unknown' }
  }
  if (checks.includes('unsafe')) {
    return { ok: false, reason: 'unsafe' }
  }

  return { ok: true }
}
