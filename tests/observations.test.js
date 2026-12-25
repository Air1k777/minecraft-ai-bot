import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { observeInventory } from '../src/observations/inventory.js'
import { observeEquipment } from '../src/observations/equipment.js'
import { observePlayers, observeMobs } from '../src/observations/entities.js'
import { observeBlocks } from '../src/observations/blocks.js'
import { observeSurroundings } from '../src/observations/surroundings.js'
import { formatInventory, formatLocationPublic, formatFind } from '../src/observations/format.js'
import { observePlayerState } from '../src/observations/playerState.js'

function requireVec3 (position) {
  if (!position || typeof position.floored !== 'function') {
    throw new TypeError('pos.floored is not a function')
  }
  return position.floored()
}

function oreBlock (position, name = 'iron_ore') {
  const pos = requireVec3(position)
  return {
    name,
    boundingBox: 'block',
    shapes: [[0, 0, 0, 1, 1, 1]],
    position: pos
  }
}

function createBot (overrides = {}) {
  const slots = Array.from({ length: 46 }, () => null)
  return {
    uuid: '999e4567-e89b-12d3-a456-426614174000',
    health: 18,
    food: 16,
    game: { dimension: 'overworld' },
    entity: {
      position: { x: 0.5, y: 64, z: 0.5 },
      onGround: true,
      isInWater: false
    },
    inventory: { slots },
    heldItem: null,
    quickBarSlot: 0,
    entities: {},
    registry: {
      itemsByName: {
        oak_log: { id: 1 },
        cobblestone: { id: 2 },
        apple: { id: 3 },
        diamond: { id: 4 },
        stone_pickaxe: { id: 5 }
      },
      blocksByName: {
        oak_log: { id: 10 },
        iron_ore: { id: 11 },
        deepslate_iron_ore: { id: 12 },
        stone: { id: 13 }
      },
      entitiesByName: {
        zombie: { type: 'hostile', category: 'Hostile mobs' },
        sheep: { type: 'animal', category: 'Passive mobs' },
        cow: { type: 'animal', category: 'Passive mobs' }
      },
      foods: { 3: { name: 'apple' } }
    },
    findBlocks () { return [] },
    blockAt (position) {
      requireVec3(position)
      return { name: 'air', boundingBox: 'empty', shapes: [] }
    },
    ...overrides
  }
}

describe('inventory observations', () => {
  it('handles an empty inventory', () => {
    const result = observeInventory(createBot())
    assert.equal(result.ok, true)
    assert.deepEqual(result.items, [])
    assert.equal(result.usedSlots, 0)
    assert.equal(result.totalSlots, 36)
    assert.match(formatInventory(result), /empty/)
  })

  it('groups identical stacks and counts used slots', () => {
    const bot = createBot()
    bot.inventory.slots[9] = { name: 'oak_log', count: 16 }
    bot.inventory.slots[10] = { name: 'oak_log', count: 8 }
    bot.inventory.slots[11] = { name: 'cobblestone', count: 8 }
    const result = observeInventory(bot)
    assert.deepEqual(result.items[0], { name: 'oak_log', count: 24 })
    assert.equal(result.usedSlots, 3)
  })

  it('filters by item and wood category', () => {
    const bot = createBot()
    bot.inventory.slots[9] = { name: 'oak_log', count: 4 }
    bot.inventory.slots[10] = { name: 'apple', count: 2 }
    assert.equal(observeInventory(bot, { item: 'oak_log' }).items[0].count, 4)
    assert.equal(observeInventory(bot, { item: 'wood' }).items[0].name, 'oak_log')
    assert.equal(observeInventory(bot, { item: 'diamond' }).items.length, 0)
  })
})

describe('equipment observations', () => {
  it('reads held and armor items', () => {
    const bot = createBot()
    bot.heldItem = { name: 'stone_pickaxe', maxDurability: 131, durabilityUsed: 10 }
    bot.inventory.slots[5] = { name: 'iron_helmet' }
    const result = observeEquipment(bot)
    assert.equal(result.mainHand.name, 'stone_pickaxe')
    assert.equal(result.mainHand.durabilityRemaining, 121)
    assert.equal(result.helmet.name, 'iron_helmet')
    assert.equal(result.offhand.name, null)
  })
})

describe('entity observations', () => {
  it('excludes the bot and missing entities', () => {
    const bot = createBot({
      entities: {
        1: { type: 'player', name: 'player', uuid: '999e4567-e89b-12d3-a456-426614174000', position: { x: 0, y: 64, z: 0 } },
        2: { type: 'player', name: 'player', uuid: '123e4567-e89b-12d3-a456-426614174000', position: { x: 3, y: 64, z: 0 } },
        3: { type: 'player', name: 'player', uuid: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' }
      }
    })
    const result = observePlayers(bot, {
      radius: 24,
      maxResults: 8,
      ownerUuid: '123e4567-e89b-12d3-a456-426614174000'
    })
    assert.equal(result.count, 1)
    assert.equal(result.ownerVisible, true)
    assert.equal(result.ownerDistance, 3)
  })

  it('classifies mobs and ignores items', () => {
    const bot = createBot({
      entities: {
        1: { type: 'hostile', name: 'zombie', position: { x: 8, y: 64, z: 0 } },
        2: { type: 'hostile', name: 'zombie', position: { x: 9, y: 64, z: 0 } },
        3: { type: 'mob', name: 'sheep', position: { x: 4, y: 64, z: 0 } },
        4: { type: 'object', name: 'item', position: { x: 1, y: 64, z: 0 } }
      }
    })
    const result = observeMobs(bot, { radius: 24, maxResults: 8 })
    assert.equal(result.entities.find((entry) => entry.name === 'zombie').count, 2)
    assert.equal(result.hostileCount, 2)
    assert.equal(result.entities.some((entry) => entry.name === 'item'), false)
  })
})

describe('block observations', () => {
  it('rejects invalid block identifiers', () => {
    const result = observeBlocks(createBot(), { block: 'not a block', radius: 16, maxResults: 8 })
    assert.equal(result.reason, 'invalid_block')
  })

  it('reports missing world search APIs', () => {
    const bot = createBot({ findBlocks: undefined })
    const result = observeBlocks(bot, { block: 'oak_log', radius: 16, maxResults: 8 })
    assert.equal(result.reason, 'world_unavailable')
  })

  it('reports visible ore and limits results', () => {
    const bot = createBot({
      findBlocks () {
        return [
          { x: 2, y: 64, z: 0 },
          { x: 3, y: 60, z: 0 }
        ]
      },
      blockAt (position) {
        const pos = requireVec3(position)
        if (pos.y === 60 || (pos.x === 2 && pos.y === 64 && pos.z === 0)) {
          return oreBlock(pos)
        }
        if (pos.x === 2 && pos.y === 65) {
          return { name: 'air', boundingBox: 'empty', shapes: [], position: pos }
        }
        return { name: 'stone', boundingBox: 'block', shapes: [[0, 0, 0, 1, 1, 1]], position: pos }
      },
      canSeeBlock (block) {
        return block.position.x === 2 && block.position.y === 64
      }
    })
    const result = observeBlocks(bot, { block: 'iron', radius: 16, maxResults: 1 })
    assert.equal(result.found, true)
    assert.equal(result.results.length, 1)
    assert.equal(result.exposedOnly, true)
    assert.match(formatFind(result), /visible iron ore/)
    assert.doesNotMatch(formatFind(result), /X:|Y:|Z:|-?\d+ -?\d+ -?\d+/)
  })

  it('does not report ore behind a solid wall', () => {
    const bot = createBot({
      findBlocks () {
        return [{ x: 4, y: 64, z: 0 }]
      },
      blockAt (position) {
        const pos = requireVec3(position)
        if (pos.x === 4 && pos.y === 64 && pos.z === 0) {
          return oreBlock(pos)
        }
        if (pos.x === 4 && pos.y === 65) {
          return { name: 'air', boundingBox: 'empty', shapes: [], position: pos }
        }
        return { name: 'stone', boundingBox: 'block', shapes: [[0, 0, 0, 1, 1, 1]], position: pos }
      },
      canSeeBlock () {
        return false
      }
    })
    const result = observeBlocks(bot, { block: 'iron_ore', radius: 16, maxResults: 8 })
    assert.equal(result.found, false)
  })

  it('does not report ore exposed only inside a hidden cave', () => {
    const bot = createBot({
      findBlocks () {
        return [{ x: 6, y: 60, z: 0 }]
      },
      blockAt (position) {
        const pos = requireVec3(position)
        if (pos.x === 6 && pos.y === 60 && pos.z === 0) {
          return oreBlock(pos)
        }
        if (pos.x === 6 && pos.y === 61) {
          return { name: 'cave_air', boundingBox: 'empty', shapes: [], position: pos }
        }
        return { name: 'stone', boundingBox: 'block', shapes: [[0, 0, 0, 1, 1, 1]], position: pos }
      },
      canSeeBlock () {
        return false
      }
    })
    const result = observeBlocks(bot, { block: 'iron_ore', radius: 16, maxResults: 8 })
    assert.equal(result.found, false)
  })

  it('does not report ore when visibility information is missing', () => {
    const bot = createBot({
      findBlocks () {
        return [{ x: 2, y: 64, z: 0 }]
      },
      blockAt (position) {
        const pos = requireVec3(position)
        if (pos.x === 2 && pos.y === 64) {
          return oreBlock(pos)
        }
        return { name: 'air', boundingBox: 'empty', shapes: [], position: pos }
      }
    })
    const result = observeBlocks(bot, { block: 'iron_ore', radius: 16, maxResults: 8 })
    assert.equal(result.found, false)
  })

  it('skips unloaded ore candidates and keeps searching', () => {
    const bot = createBot({
      findBlocks () {
        return [
          { x: 2, y: 64, z: 0 },
          { x: 5, y: 64, z: 0 }
        ]
      },
      blockAt (position) {
        const pos = requireVec3(position)
        if (pos.x === 2 && pos.y === 64) {
          return null
        }
        if (pos.x === 5 && pos.y === 64 && pos.z === 0) {
          return oreBlock(pos)
        }
        return { name: 'air', boundingBox: 'empty', shapes: [], position: pos }
      },
      canSeeBlock (block) {
        return block.position.x === 5
      }
    })
    const result = observeBlocks(bot, { block: 'iron_ore', radius: 16, maxResults: 8 })
    assert.equal(result.found, true)
    assert.equal(result.results[0].position.x, 5)
  })

  it('does not let hidden ore hide a later visible candidate', () => {
    const bot = createBot({
      findBlocks () {
        return [
          { x: 2, y: 64, z: 0 },
          { x: 8, y: 64, z: 0 }
        ]
      },
      blockAt (position) {
        const pos = requireVec3(position)
        if ((pos.x === 2 || pos.x === 8) && pos.y === 64 && pos.z === 0) {
          return oreBlock(pos)
        }
        return { name: 'stone', boundingBox: 'block', shapes: [[0, 0, 0, 1, 1, 1]], position: pos }
      },
      canSeeBlock (block) {
        return block.position.x === 8
      }
    })
    const result = observeBlocks(bot, { block: 'iron_ore', radius: 16, maxResults: 1 })
    assert.equal(result.found, true)
    assert.equal(result.results[0].position.x, 8)
  })
})

describe('surroundings observations', () => {
  it('reads nearby hazards with Vec3 blockAt arguments', () => {
    const bot = createBot({
      entity: {
        position: { x: 0.5, y: 64, z: 0.5 },
        onGround: true,
        isInWater: false
      },
      blockAt (position) {
        const pos = requireVec3(position)
        if (pos.x === 1 && pos.y === 64 && pos.z === 0) {
          return { name: 'lava', boundingBox: 'empty', shapes: [] }
        }
        return { name: 'air', boundingBox: 'empty', shapes: [] }
      }
    })
    const result = observeSurroundings(bot, {
      observationRadius: 24,
      blockSearchRadius: 16,
      maxSearchResults: 8
    })
    assert.equal(result.ok, true)
    assert.deepEqual(result.hazards, ['lava'])
  })
})

describe('location privacy', () => {
  it('keeps exact coordinates out of public chat', () => {
    const result = observePlayerState(createBot({
      entity: { position: { x: -1083.2, y: 76.1, z: 443.8 }, onGround: true }
    }))
    const message = formatLocationPublic(result)
    assert.match(message, /Overworld/)
    assert.doesNotMatch(message, /-1083|443/)
  })
})
