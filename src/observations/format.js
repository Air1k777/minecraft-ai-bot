import { formatRegistryName } from './names.js'

function clip (message, maxLength = 240) {
  if (message.length <= maxLength) {
    return message
  }
  return `${message.slice(0, maxLength - 3)}...`
}

function formatItemList (items) {
  return items.map((item) => `${item.count} ${formatRegistryName(item.name, item.count)}`).join(', ')
}

export function formatInventory (result) {
  if (!result.ok) {
    if (result.reason === 'unknown_item' || result.reason === 'invalid_item') {
      return 'I do not recognize that item.'
    }
    return 'I cannot read my inventory right now.'
  }

  if (result.filter && result.items.length === 0) {
    return `I do not have any ${formatRegistryName(result.filter)}. ${result.usedSlots} of ${result.totalSlots} slots used.`
  }
  if (result.items.length === 0) {
    return `Inventory is empty. 0 of ${result.totalSlots} slots used.`
  }

  return clip(`Inventory: ${formatItemList(result.items)}. ${result.usedSlots} of ${result.totalSlots} slots used.`)
}

function formatEquipped (label, item) {
  if (!item?.name) {
    return `${label}: empty`
  }
  if (item.durabilityRemaining != null && item.maxDurability != null) {
    return `${label}: ${formatRegistryName(item.name)} (${item.durabilityRemaining}/${item.maxDurability})`
  }
  return `${label}: ${formatRegistryName(item.name)}`
}

export function formatEquipment (result) {
  if (!result.ok) {
    return 'I cannot read my equipment right now.'
  }

  const armor = [result.helmet, result.chestplate, result.leggings, result.boots]
    .filter((item) => item?.name)
    .map((item) => formatRegistryName(item.name))

  return clip([
    formatEquipped('Main hand', result.mainHand),
    armor.length > 0 ? `Armor: ${armor.join(', ')}` : 'Armor: none',
    formatEquipped('Offhand', result.offhand)
  ].join('. ') + '.')
}

export function formatStatus (result) {
  if (!result.ok) {
    return 'I cannot read my status right now.'
  }

  const health = result.health == null ? 'unknown' : `${result.health}/20`
  const food = result.food == null ? 'unknown' : `${result.food}/20`
  let activity = 'waiting'
  if (result.currentAction === 'follow' || result.currentAction === 'following') activity = 'following you'
  else if (result.currentAction === 'come') activity = 'coming to you'
  else if (result.currentAction === 'goto') activity = 'navigating'
  else if (result.currentAction === 'recover') activity = 'recovering a path'
  else if (result.currentAction && result.currentAction !== 'none') activity = result.currentAction

  return `Health ${health}, food ${food}. Currently ${activity}.`
}

export function formatLocationPublic (result) {
  if (!result.ok || !result.dimension) {
    return 'I cannot read my location right now.'
  }
  return `I am in the ${result.dimension}. Exact coordinates are only in the bot console.`
}

export function formatLocationPrivate (result) {
  if (!result.position) {
    return 'Position unavailable'
  }
  return `X: ${result.position.x} Y: ${result.position.y} Z: ${result.position.z} Dimension: ${result.dimension}`
}

export function formatPlayers (result) {
  if (!result.ok) {
    return 'I cannot see nearby player entities right now.'
  }
  if (result.count === 0) {
    return 'I do not see any nearby player entities.'
  }

  const owner = result.ownerVisible
    ? ` You are about ${result.ownerDistance} blocks away.`
    : ' I cannot see you right now.'
  return `I see ${result.count} nearby player ${result.count === 1 ? 'entity' : 'entities'}.${owner}`
}

export function formatMobs (result) {
  if (!result.ok) {
    return 'I cannot inspect nearby creatures right now.'
  }
  if (result.entities.length === 0) {
    return "I don't see any nearby matching creatures."
  }

  const summary = result.entities
    .map((entry) => `${entry.count} ${formatRegistryName(entry.name, entry.count)}`)
    .join(', ')
  const closestHostile = result.closestHostile
    ? ` Closest hostile: ${formatRegistryName(result.closestHostile.name)} about ${result.closestHostile.nearestDistance} blocks.`
    : " I don't see any nearby hostile mobs."
  return clip(`Nearby: ${summary}.${closestHostile}`)
}

export function formatFind (result) {
  if (!result.ok) {
    if (result.reason === 'unknown_block' || result.reason === 'invalid_block') {
      return 'I do not recognize that block.'
    }
    return 'World information is unavailable right now.'
  }
  if (!result.found) {
    const exposure = result.exposedOnly ? ' exposed' : ''
    return `I did not find any${exposure} ${formatRegistryName(result.query)} in the searched loaded area.`
  }

  const exposure = result.exposedOnly ? 'exposed ' : ''
  return `I found ${exposure}${formatRegistryName(result.block)} about ${result.distance} blocks away.`
}

export function formatSurroundings (result) {
  if (!result.ok) {
    return 'I cannot inspect my surroundings right now.'
  }

  const weather = result.raining === true ? 'raining' : result.raining === false ? 'clear' : 'unknown weather'
  const hostile = result.hostileCount > 0
    ? `${result.hostileCount} hostile ${result.hostileCount === 1 ? 'mob' : 'mobs'}`
    : 'no nearby hostile mobs'
  const wood = result.nearbyWood > 0 ? `${result.nearbyWood} nearby wood blocks` : 'no nearby wood in the short search'
  const hazards = result.hazards.length > 0 ? ` Hazards: ${result.hazards.map((name) => formatRegistryName(name)).join(', ')}.` : ''
  return clip(`I am in the ${result.dimension}. It is ${result.time} and ${weather}. I see ${result.playerEntities} player entities and ${hostile}. I see ${wood}.${hazards}`)
}
