import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { Vec3 } from 'vec3'
import { inspectDestination } from '../src/navigation/coordinates.js'
import { observeSurroundings } from '../src/observations/surroundings.js'
import { asVec3 } from '../src/minecraft/positions.js'

const require = createRequire(import.meta.url)
const registry = require('prismarine-registry')('26.1')
const World = require('prismarine-world')(registry)
const Chunk = require('prismarine-chunk')(registry)

async function createLoadedWorld () {
  const world = new World(null)
  const chunk = new Chunk({ minY: -64, worldHeight: 384 })
  await world.setColumn(0, 0, chunk)

  const stone = registry.blocksByName.stone.defaultState
  const air = registry.blocksByName.air.defaultState
  const lava = registry.blocksByName.lava.defaultState
  for (let x = 0; x < 16; x += 1) {
    for (let z = 0; z < 16; z += 1) {
      chunk.setBlockStateId(new Vec3(x, 63, z), stone)
      chunk.setBlockStateId(new Vec3(x, 64, z), air)
      chunk.setBlockStateId(new Vec3(x, 65, z), air)
    }
  }
  chunk.setBlockStateId(new Vec3(2, 64, 2), lava)

  return world
}

describe('installed world Vec3 contract', () => {
  it('reproduces the prismarine-world floored requirement', async () => {
    const world = await createLoadedWorld()
    assert.throws(() => world.sync.getBlock({ x: 1, y: 64, z: 1 }), /floored/)
    const block = world.sync.getBlock(new Vec3(1, 64, 1))
    assert.equal(block.name, 'air')
    assert.equal(typeof block.position.offset, 'function')
  })

  it('lets destination inspection read a real WorldSync column', async () => {
    const world = await createLoadedWorld()
    const bot = {
      game: { minY: -64, height: 384 },
      blockAt (position) {
        return world.sync.getBlock(position)
      }
    }
    assert.equal(inspectDestination(bot, { x: 1, y: 64, z: 1 }).ok, true)
    assert.equal(inspectDestination(bot, { x: 1, y: 63, z: 1 }).reason, 'unsafe')
    assert.equal(inspectDestination(bot, { x: 2, y: 64, z: 2 }).reason, 'unsafe')
  })

  it('lets surroundings scanning use Vec3 offsets against WorldSync', async () => {
    const world = await createLoadedWorld()
    const bot = {
      entity: { position: asVec3({ x: 1.5, y: 64, z: 1.5 }), onGround: true },
      game: { dimension: 'overworld' },
      time: { timeOfDay: 1000 },
      entities: {},
      players: {},
      registry: {
        blocksByName: registry.blocksByName,
        entitiesByName: {}
      },
      findBlocks () { return [] },
      blockAt (position) {
        return world.sync.getBlock(position)
      }
    }
    const result = observeSurroundings(bot, {
      observationRadius: 24,
      blockSearchRadius: 16,
      maxSearchResults: 8
    })
    assert.equal(result.ok, true)
    assert.equal(result.hazards.includes('lava'), true)
  })
})
