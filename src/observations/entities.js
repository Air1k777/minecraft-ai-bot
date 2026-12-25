import { classifyMob, isCreatureEntity, resolveFilter } from './categories.js'
import { distanceBetween, roundDistance } from './names.js'

function entityName (entity) {
  return entity?.name ?? entity?.mobType ?? null
}

function isPlayerEntity (entity) {
  return entity?.type === 'player' || entity?.name === 'player'
}

/**
 * Observes nearby loaded player-like entities. NPCs cannot be identified reliably.
 *
 * @param {object} bot
 * @param {{ radius: number, maxResults: number, ownerUuid?: string }} options
 */
export function observePlayers (bot, options) {
  const origin = bot?.entity?.position
  if (!origin) {
    return { ok: false, reason: 'world_unavailable' }
  }

  const found = []
  for (const entity of Object.values(bot.entities ?? {})) {
    if (!entity || entity === bot.entity || !isPlayerEntity(entity) || !entity.position) {
      continue
    }
    if (bot.uuid && entity.uuid && entity.uuid === bot.uuid) {
      continue
    }

    const distance = distanceBetween(origin, entity.position)
    if (distance == null || distance > options.radius) {
      continue
    }

    found.push({
      distance,
      isOwner: Boolean(options.ownerUuid && entity.uuid && entity.uuid === options.ownerUuid)
    })
  }

  found.sort((left, right) => left.distance - right.distance)
  const owner = found.find((entry) => entry.isOwner) ?? null

  return {
    ok: true,
    count: found.length,
    nearestDistance: found[0] ? roundDistance(found[0].distance) : null,
    ownerVisible: Boolean(owner),
    ownerDistance: owner ? roundDistance(owner.distance) : null,
    entities: found.slice(0, options.maxResults).map((entry) => ({
      kind: 'player_entity',
      distance: roundDistance(entry.distance),
      isOwner: entry.isOwner
    }))
  }
}

/**
 * Observes nearby loaded creatures and groups them by registry name.
 *
 * @param {object} bot
 * @param {{ radius: number, maxResults: number, filter?: string }} options
 */
export function observeMobs (bot, options) {
  const origin = bot?.entity?.position
  if (!origin) {
    return { ok: false, reason: 'world_unavailable' }
  }

  const filter = options.filter ? resolveFilter(options.filter) : null
  if (options.filter && !filter) {
    return { ok: false, reason: 'invalid_filter' }
  }

  const groups = new Map()
  for (const entity of Object.values(bot.entities ?? {})) {
    if (!isCreatureEntity(entity) || !entity.position) {
      continue
    }

    const name = entityName(entity)
    const distance = distanceBetween(origin, entity.position)
    if (!name || distance == null || distance > options.radius) {
      continue
    }

    const classification = classifyMob(bot.registry, name)
    if (filter?.kind === 'identifier' && name !== filter.name) {
      continue
    }
    if (filter?.kind === 'category') {
      if (['hostile', 'passive', 'neutral'].includes(filter.name)) {
        if (classification !== filter.name) {
          continue
        }
      } else if (name !== filter.name) {
        continue
      }
    }

    const current = groups.get(name) ?? {
      name,
      count: 0,
      nearestDistance: distance,
      classification
    }
    current.count += 1
    current.nearestDistance = Math.min(current.nearestDistance, distance)
    groups.set(name, current)
  }

  const entities = [...groups.values()]
    .sort((left, right) => left.nearestDistance - right.nearestDistance || left.name.localeCompare(right.name))
    .slice(0, options.maxResults)
    .map((entry) => ({
      name: entry.name,
      count: entry.count,
      nearestDistance: roundDistance(entry.nearestDistance),
      classification: entry.classification
    }))

  const hostile = entities.filter((entry) => entry.classification === 'hostile')
  return {
    ok: true,
    entities,
    hostileCount: hostile.reduce((sum, entry) => sum + entry.count, 0),
    closestHostile: hostile[0] ?? null
  }
}
