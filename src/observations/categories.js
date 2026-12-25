import { normalizeIdentifier } from './names.js'

const WOOD_SUFFIXES = ['_log', '_wood', '_stem', '_hyphae', '_planks']

const CATEGORY_ALIASES = Object.freeze({
  wood: 'wood',
  log: 'wood',
  logs: 'wood',
  tree: 'wood',
  trees: 'wood',
  plank: 'wood',
  planks: 'wood',
  iron: 'iron',
  coal: 'coal',
  food: 'food',
  foods: 'food',
  pickaxe: 'pickaxe',
  pickaxes: 'pickaxe',
  weapon: 'weapon',
  weapons: 'weapon'
})

const NEUTRAL_MOBS = new Set([
  'enderman',
  'wolf',
  'bee',
  'iron_golem',
  'piglin',
  'zombified_piglin',
  'polar_bear',
  'llama',
  'trader_llama',
  'panda',
  'dolphin',
  'goat',
  'fox'
])

/**
 * Resolves a user filter to a maintained category or a registry identifier.
 * @param {unknown} value
 * @returns {{ kind: 'category', name: string } | { kind: 'identifier', name: string } | null}
 */
export function resolveFilter (value) {
  const name = normalizeIdentifier(value)
  if (!name) {
    return null
  }
  if (CATEGORY_ALIASES[name]) {
    return { kind: 'category', name: CATEGORY_ALIASES[name] }
  }
  return { kind: 'identifier', name }
}

export function isWoodName (name) {
  return WOOD_SUFFIXES.some((suffix) => name.endsWith(suffix))
}

export function isPickaxeName (name) {
  return name.endsWith('_pickaxe')
}

export function isWeaponName (name) {
  return name.endsWith('_sword') || name.endsWith('_axe') || name === 'bow' || name === 'crossbow' || name === 'trident' || name === 'mace'
}

function foodNames (registry) {
  const names = new Set()
  const foods = registry?.foods
  if (foods && typeof foods === 'object') {
    for (const food of Object.values(foods)) {
      if (food?.name) {
        names.add(food.name)
      }
    }
  }
  return names
}

/**
 * Returns registry block names for a find/inventory category.
 * @param {object} registry
 * @param {string} category
 * @param {'item' | 'block'} kind
 * @returns {string[]}
 */
export function namesForCategory (registry, category, kind = 'block') {
  const source = kind === 'item' ? registry?.itemsByName : registry?.blocksByName
  const names = Object.keys(source ?? {})

  if (category === 'wood') {
    return names.filter((name) => isWoodName(name) && (kind === 'item' || name.endsWith('_log') || name.endsWith('_stem') || name.endsWith('_wood') || name.endsWith('_hyphae')))
  }
  if (category === 'iron') {
    return names.filter((name) => name === 'iron_ore' || name === 'deepslate_iron_ore' || (kind === 'item' && (name === 'raw_iron' || name === 'iron_ingot')))
  }
  if (category === 'coal') {
    return names.filter((name) => name === 'coal_ore' || name === 'deepslate_coal_ore' || (kind === 'item' && name === 'coal'))
  }
  if (category === 'food') {
    const foods = foodNames(registry)
    return names.filter((name) => foods.has(name))
  }
  if (category === 'pickaxe') {
    return names.filter((name) => isPickaxeName(name))
  }
  if (category === 'weapon') {
    return names.filter((name) => isWeaponName(name))
  }
  return []
}

export function isOreName (name) {
  return name.endsWith('_ore') || name === 'ancient_debris'
}

export function classifyMob (registry, entityName) {
  if (!entityName) {
    return 'unknown'
  }
  if (NEUTRAL_MOBS.has(entityName)) {
    return 'neutral'
  }

  const info = registry?.entitiesByName?.[entityName]
  const type = info?.type
  if (type === 'hostile') {
    return 'hostile'
  }
  if (type === 'animal' || type === 'water_creature' || type === 'ambient' || info?.category === 'Passive mobs') {
    return 'passive'
  }
  return 'unknown'
}

export function isCreatureEntity (entity) {
  if (!entity || entity.type === 'player' || entity.name === 'player') {
    return false
  }
  if (entity.type === 'object' || entity.type === 'projectile' || entity.type === 'orb' || entity.type === 'other' || entity.type === 'global') {
    return false
  }
  const name = entity.name ?? entity.mobType
  if (!name || name === 'item' || name === 'armor_stand' || name === 'experience_orb') {
    return false
  }
  return entity.type === 'mob' || entity.type === 'hostile' || Boolean(entity.mobType)
}
