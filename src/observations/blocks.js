import { asVec3 } from '../minecraft/positions.js'
import { isOreName, namesForCategory, resolveFilter } from './categories.js'
import { distanceBetween, roundDistance } from './names.js'

const MAX_ORE_CANDIDATES = 64

function readBlock (bot, position) {
  const vec = asVec3(position)
  if (!vec || typeof bot?.blockAt !== 'function') {
    return null
  }
  return bot.blockAt(vec)
}

/**
 * Ore visibility requires Mineflayer line of sight. Adjacent air is not enough.
 *
 * @param {object} bot
 * @param {object | null} block
 * @returns {boolean}
 */
function isVisibleBlock (bot, block) {
  if (!block?.position || typeof bot.canSeeBlock !== 'function') {
    return false
  }
  try {
    return bot.canSeeBlock(block) === true
  } catch {
    return false
  }
}

function matchingIds (registry, names) {
  return names
    .map((name) => registry?.blocksByName?.[name]?.id)
    .filter((id) => Number.isInteger(id))
}

function candidateCount (maxResults, requireVisibility) {
  if (!requireVisibility) {
    return Math.max(maxResults * 4, maxResults)
  }
  return Math.min(MAX_ORE_CANDIDATES, Math.max(maxResults * 8, maxResults))
}

/**
 * Searches loaded blocks with a bounded radius. Ore results must be visible.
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

  const requireVisibility = names.some((name) => isOreName(name))
  let positions
  try {
    positions = bot.findBlocks({
      matching: ids,
      maxDistance: options.radius,
      count: candidateCount(options.maxResults, requireVisibility)
    }) ?? []
  } catch {
    return { ok: false, reason: 'world_unavailable' }
  }

  const matches = []
  for (const position of positions) {
    const vec = asVec3(position)
    if (!vec) {
      continue
    }
    const block = readBlock(bot, vec)
    if (!block) {
      continue
    }
    if (requireVisibility && !isVisibleBlock(bot, block)) {
      continue
    }
    const distance = distanceBetween(bot.entity.position, vec)
    if (distance == null) {
      continue
    }
    matches.push({
      name: block.name ?? filter.name,
      distance,
      position: {
        x: Math.floor(vec.x),
        y: Math.floor(vec.y),
        z: Math.floor(vec.z)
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
    exposedOnly: requireVisibility,
    results: limited.map((entry) => ({
      name: entry.name,
      distance: roundDistance(entry.distance),
      position: entry.position
    }))
  }
}
