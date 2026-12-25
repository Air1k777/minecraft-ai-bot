import { asVec3 } from '../minecraft/positions.js'
import { observeBlocks } from './blocks.js'
import { observeMobs, observePlayers } from './entities.js'
import { observePlayerState } from './playerState.js'

const HAZARD_NAMES = new Set([
  'lava',
  'fire',
  'soul_fire',
  'cactus',
  'magma_block',
  'sweet_berry_bush',
  'powder_snow',
  'campfire',
  'soul_campfire'
])

function timeLabel (bot) {
  const timeOfDay = bot?.time?.timeOfDay
  if (!Number.isFinite(timeOfDay)) {
    return 'unknown'
  }
  return timeOfDay >= 13000 && timeOfDay <= 23000 ? 'night' : 'day'
}

function nearbyHazards (bot, radius = 4) {
  const origin = asVec3(bot?.entity?.position)
  if (!origin || typeof bot.blockAt !== 'function') {
    return []
  }

  const found = new Set()
  const base = origin.floored()
  for (let dx = -radius; dx <= radius; dx += 1) {
    for (let dy = -1; dy <= 2; dy += 1) {
      for (let dz = -radius; dz <= radius; dz += 1) {
        const block = bot.blockAt(base.offset(dx, dy, dz))
        if (block && HAZARD_NAMES.has(block.name)) {
          found.add(block.name)
        }
      }
    }
  }
  return [...found]
}

/**
 * Builds a bounded overview of the immediate environment.
 *
 * @param {object} bot
 * @param {{ observationRadius: number, blockSearchRadius: number, maxSearchResults: number, ownerUuid?: string }} options
 */
export function observeSurroundings (bot, options) {
  const state = observePlayerState(bot)
  if (!bot?.entity?.position) {
    return { ok: false, reason: 'world_unavailable' }
  }

  const players = observePlayers(bot, {
    radius: options.observationRadius,
    maxResults: options.maxSearchResults,
    ownerUuid: options.ownerUuid
  })
  const mobs = observeMobs(bot, {
    radius: options.observationRadius,
    maxResults: options.maxSearchResults
  })
  const wood = observeBlocks(bot, {
    block: 'wood',
    radius: Math.min(options.blockSearchRadius, 12),
    maxResults: 3
  })

  return {
    ok: true,
    dimension: state.dimension,
    time: timeLabel(bot),
    raining: typeof bot.isRaining === 'boolean' ? bot.isRaining : null,
    playerEntities: players.ok ? players.count : 0,
    ownerVisible: players.ok ? players.ownerVisible : false,
    hostileCount: mobs.ok ? mobs.hostileCount : 0,
    closestHostile: mobs.ok ? mobs.closestHostile : null,
    nearbyWood: wood.ok && wood.found ? wood.count : 0,
    hazards: nearbyHazards(bot)
  }
}
