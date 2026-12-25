import { isOreName, namesForCategory, resolveFilter } from './categories.js'
import { distanceBetween, roundDistance } from './names.js'

const AIR_NAMES = new Set(['air', 'cave_air', 'void_air'])

function isAirLike (block) {
  return !block || AIR_NAMES.has(block.name) || block.boundingBox === 'empty'
}

function isExposed (bot, position) {
  const offsets = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1]
  ]

  for (const [x, y, z] of offsets) {
    const neighbor = bot.blockAt?.(position.offset?.(x, y, z) ?? {
      x: position.x + x,
      y: position.y + y,
      z: position.z + z
    })
    if (neighbor && isAirLike(neighbor)) {
      return true
    }
  }

  const block = bot.blockAt?.(position)
  if (block && typeof bot.canSeeBlock === 'function') {
    try {
      return bot.canSeeBlock(block) === true
    } catch {
      return false
    }
  }
  return false
}

function matchingIds (registry, names) {
  return names
    .map((name) => registry?.blocksByName?.[name]?.id)
    .filter((id) => Number.isInteger(id))
}

/**
 * Searches loaded blocks with a bounded radius. Ore results must be exposed.
 *
 * @param {object} bot
 * @param {{ block: string, radius: number, maxResults: number }} options
 */
export function observeBlocks (bot, options) {
  if (!bot?.entity?.position || typeof bot.findBlocks !== 'function') {
    return { ok: false, reason: 'world_unavailable' }
  }

  const filter = resolveFilter(options.block)
  if (!filter) {
    return { ok: false, reason: 'invalid_block' }
  }

  let names
  if (filter.kind === 'category') {
    names = namesForCategory(bot.registry, filter.name, 'block')
    if (names.length === 0) {
      return { ok: false, reason: 'unknown_block' }
    }
  } else {
    if (!bot.registry?.blocksByName?.[filter.name]) {
      return { ok: false, reason: 'unknown_block' }
    }
    names = [filter.name]
  }

  const ids = matchingIds(bot.registry, names)
  if (ids.length === 0) {
    return { ok: false, reason: 'unknown_block' }
  }

  let positions
  try {
    positions = bot.findBlocks({
      matching: ids,
      maxDistance: options.radius,
      count: Math.max(options.maxResults * 4, options.maxResults)
    }) ?? []
  } catch {
    return { ok: false, reason: 'world_unavailable' }
  }

  const requireExposure = names.some((name) => isOreName(name))
  const matches = []
  for (const position of positions) {
    if (!position) {
      continue
    }
    const block = bot.blockAt?.(position)
    if (!block) {
      continue
    }
    if (requireExposure && !isExposed(bot, position)) {
      continue
    }
    const distance = distanceBetween(bot.entity.position, position)
    if (distance == null) {
      continue
    }
    matches.push({
      name: block.name ?? filter.name,
      distance,
      exposed: requireExposure ? true : isExposed(bot, position),
      position: {
        x: Math.floor(position.x),
        y: Math.floor(position.y),
        z: Math.floor(position.z)
      }
    })
  }

  matches.sort((left, right) => left.distance - right.distance)
  const limited = matches.slice(0, options.maxResults)
  const nearest = limited[0] ?? null

  return {
    ok: true,
    found: Boolean(nearest),
    query: filter.name,
    count: matches.length,
    block: nearest?.name ?? null,
    distance: nearest ? roundDistance(nearest.distance) : null,
    exposedOnly: requireExposure,
    results: limited.map((entry) => ({
      name: entry.name,
      distance: roundDistance(entry.distance),
      position: entry.position
    }))
  }
}
