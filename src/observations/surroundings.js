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
  const origin = bot?.entity?.position
  if (!origin || typeof bot.blockAt !== 'function') {
    return []
  }

  const found = new Set()
  const startX = Math.floor(origin.x) - radius
  const startY = Math.floor(origin.y) - 1
  const startZ = Math.floor(origin.z) - radius
  for (let x = startX; x <= startX + radius * 2; x += 1) {
    for (let y = startY; y <= startY + 3; y += 1) {
      for (let z = startZ; z <= startZ + radius * 2; z += 1) {
        const block = bot.blockAt({ x, y, z })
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
