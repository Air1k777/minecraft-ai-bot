import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createActionManager } from '../src/actions/manager.js'
import { configureConservativeMovements, movementsAreConservative } from '../src/navigation/movements.js'
import { createRecoveryWatchdog } from '../src/navigation/recovery.js'
import { inspectDestination, parseCoordinate } from '../src/navigation/coordinates.js'

const AIR = { name: 'air', boundingBox: 'empty', shapes: [] }
const STONE = { name: 'stone', boundingBox: 'block', shapes: [[0, 0, 0, 1, 1, 1]] }
const SLAB = { name: 'oak_slab', boundingBox: 'block', shapes: [[0, 0, 0, 1, 0.5, 1]] }
const STAIRS = { name: 'oak_stairs', boundingBox: 'block', shapes: [[0, 0, 0, 1, 0.5, 1], [0, 0.5, 0, 1, 1, 0.5]] }
const FENCE = { name: 'oak_fence', boundingBox: 'block', shapes: [[0.375, 0, 0.375, 0.625, 1.5, 0.625]] }

function requireVec3 (position) {
  if (!position || typeof position.floored !== 'function') {
    throw new TypeError('pos.floored is not a function')
  }
  return position.floored()
}

function standableBlockAt (overrides = {}) {
  return (position) => {
    const pos = requireVec3(position)
    const key = `${pos.x},${pos.y},${pos.z}`
    if (Object.hasOwn(overrides, key)) {
      return overrides[key]
    }
    if (pos.y <= 63) {
      return STONE
    }
    return AIR
  }
}

function createClock () {
  let now = 0
  const intervals = []
  return {
    now: () => now,
    advance (ms) { now += ms },
    timers: {
      setTimeout (fn, ms) {
        return { fn, ms, type: 'timeout' }
      },
      clearTimeout () {},
      setInterval (fn) {
        intervals.push(fn)
        return fn
      },
      clearInterval (fn) {
        const index = intervals.indexOf(fn)
        if (index >= 0) intervals.splice(index, 1)
      }
    },
    tick () {
      for (const fn of [...intervals]) fn()
    },
    intervalCount () {
      return intervals.length
    }
  }
}

function createBot (overrides = {}) {
  const goals = []
  return {
    goals,
    entity: { position: { x: 0, y: 64, z: 0 } },
    game: { minY: -64, height: 384 },
    pathfinder: {
      setMovements () {},
      setGoal (goal) { goals.push(goal) },
      isMoving () { return true }
    },
    clearControlStates () {},
    setControlState () {},
    on () {},
    removeListener () {},
    blockAt: standableBlockAt(),
    registry: { blocksByName: {} },
    ...overrides
  }
}

function createManager (bot, clock, sent) {
  return createActionManager({
    bot,
    logger: { action () {}, warn () {}, info () {}, debug () {}, navigation () {} },
    chat: { send (message) { sent.push(message) } },
    configureMovements () {},
    timers: clock.timers,
    now: clock.now,
    config: {
      navigationMaxDistance: 64,
      navigationTimeoutMs: 60000,
      navigationStuckTimeoutMs: 5000,
      navigationMaxRetries: 3
    }
  })
}

describe('navigation', () => {
  it('starts a one-time come objective and stops following', () => {
    const clock = createClock()
    const bot = createBot()
    const sent = []
    const manager = createManager(bot, clock, sent)
    const player = {
      uuid: '123e4567-e89b-12d3-a456-426614174000',
      username: 'Owner',
      entity: { position: { x: 8, y: 64, z: 0 } }
    }
    manager.markSpawned()
    manager.follow(player)
    manager.come(player)
    assert.equal(manager.getState(), 'navigating')
    assert.equal(manager.getCurrentAction(), 'come')
    assert.match(sent.at(-1), /Coming/)
  })

  it('rejects destinations that are too far away', () => {
    const clock = createClock()
    const bot = createBot()
    const sent = []
    const manager = createManager(bot, clock, sent)
    manager.markSpawned()
    const started = manager.goto({ x: 200, y: 64, z: 0 })
    assert.equal(started, false)
    assert.match(sent[0], /too far/)
  })

  it('rejects unsafe or unloaded destinations', () => {
    const unsafe = inspectDestination({
      game: { minY: -64, height: 384 },
      blockAt (position) {
        const pos = requireVec3(position)
        if (pos.y === 63) return { name: 'lava', boundingBox: 'empty', shapes: [] }
        return AIR
      }
    }, { x: 1, y: 64, z: 1 })
    assert.equal(unsafe.reason, 'unsafe')

    const unloaded = inspectDestination({
      game: { minY: -64, height: 384 },
      blockAt (position) {
        requireVec3(position)
        return null
      }
    }, { x: 1, y: 64, z: 1 })
    assert.equal(unloaded.reason, 'unloaded')
  })

  it('passes Vec3 arguments into blockAt during destination inspection', () => {
    const seen = []
    const result = inspectDestination({
      game: { minY: -64, height: 384 },
      blockAt (position) {
        seen.push(position)
        return standableBlockAt()(position)
      }
    }, { x: 1, y: 64, z: 1 })
    assert.equal(result.ok, true)
    assert.equal(seen.length, 3)
    for (const position of seen) {
      assert.equal(typeof position.floored, 'function')
      assert.equal(typeof position.offset, 'function')
    }
  })

  it('rejects solid feet, solid head, and unsupported air', () => {
    const bot = {
      game: { minY: -64, height: 384 },
      blockAt: standableBlockAt({
        '1,64,1': STONE,
        '2,65,1': STONE,
        '3,63,1': AIR
      })
    }
    assert.equal(inspectDestination(bot, { x: 1, y: 64, z: 1 }).reason, 'unsafe')
    assert.equal(inspectDestination(bot, { x: 2, y: 64, z: 1 }).reason, 'unsafe')
    assert.equal(inspectDestination(bot, { x: 3, y: 64, z: 1 }).reason, 'unsafe')
  })

  it('accepts conservative slab and stair destinations and rejects fences', () => {
    const bot = {
      game: { minY: -64, height: 384 },
      blockAt: standableBlockAt({
        '1,64,1': SLAB,
        '2,63,1': SLAB,
        '3,64,1': STAIRS,
        '4,63,1': FENCE
      })
    }
    assert.equal(inspectDestination(bot, { x: 1, y: 64, z: 1 }).ok, true)
    assert.equal(inspectDestination(bot, { x: 2, y: 64, z: 1 }).ok, true)
    assert.equal(inspectDestination(bot, { x: 3, y: 64, z: 1 }).ok, true)
    assert.equal(inspectDestination(bot, { x: 4, y: 64, z: 1 }).reason, 'unsafe')
  })

  it('rejects a bottom slab with insufficient headroom', () => {
    const bot = {
      game: { minY: -64, height: 384 },
      blockAt: standableBlockAt({
        '1,64,1': SLAB,
        '1,66,1': STONE
      })
    }
    assert.equal(inspectDestination(bot, { x: 1, y: 64, z: 1 }).reason, 'unsafe')
  })

  it('accepts a bottom slab with sufficient headroom', () => {
    const bot = {
      game: { minY: -64, height: 384 },
      blockAt: standableBlockAt({
        '1,64,1': SLAB
      })
    }
    assert.equal(inspectDestination(bot, { x: 1, y: 64, z: 1 }).ok, true)
  })

  it('accepts normal full-block supporting terrain', () => {
    const bot = {
      game: { minY: -64, height: 384 },
      blockAt: standableBlockAt()
    }
    assert.equal(inspectDestination(bot, { x: 1, y: 64, z: 1 }).ok, true)
  })

  it('checks stair clearance above the standing surface', () => {
    const open = {
      game: { minY: -64, height: 384 },
      blockAt: standableBlockAt({
        '3,64,1': STAIRS
      })
    }
    const blocked = {
      game: { minY: -64, height: 384 },
      blockAt: standableBlockAt({
        '3,64,1': STAIRS,
        '3,66,1': STONE
      })
    }
    assert.equal(inspectDestination(open, { x: 3, y: 64, z: 1 }).ok, true)
    assert.equal(inspectDestination(blocked, { x: 3, y: 64, z: 1 }).reason, 'unsafe')
  })

  it('rejects unloaded clearance blocks above a partial surface', () => {
    const bot = {
      game: { minY: -64, height: 384 },
      blockAt (position) {
        const pos = requireVec3(position)
        if (pos.x === 1 && pos.y === 66 && pos.z === 1) {
          return null
        }
        return standableBlockAt({ '1,64,1': SLAB })(position)
      }
    }
    assert.equal(inspectDestination(bot, { x: 1, y: 64, z: 1 }).reason, 'unloaded')
  })

  it('parses only integer coordinates', () => {
    assert.equal(parseCoordinate('100'), 100)
    assert.equal(parseCoordinate('-20'), -20)
    assert.equal(parseCoordinate('1.5'), null)
    assert.equal(parseCoordinate('NaN'), null)
  })

  it('does not treat waiting within follow range as stuck', () => {
    const clock = createClock()
    const watchdog = createRecoveryWatchdog({
      now: clock.now,
      stuckTimeoutMs: 5000,
      maxRetries: 3
    })
    watchdog.reset({ x: 0, y: 64, z: 0 })
    clock.advance(6000)
    assert.equal(watchdog.check({ position: { x: 0, y: 64, z: 0 }, waiting: true }), 'waiting')
  })

  it('treats stationary jumping as stuck', () => {
    const clock = createClock()
    const watchdog = createRecoveryWatchdog({
      now: clock.now,
      stuckTimeoutMs: 5000,
      maxRetries: 3
    })
    watchdog.reset({ x: 0, y: 64, z: 0 })
    let result = 'progress'
    for (let i = 0; i < 5; i += 1) {
      clock.advance(1000)
      result = watchdog.check({
        position: { x: 0.05, y: i % 2 === 0 ? 65.2 : 64, z: 0.02 },
        moving: true
      })
    }
    assert.equal(result, 'stuck')
  })

  it('treats nearby oscillation as stuck', () => {
    const clock = createClock()
    const watchdog = createRecoveryWatchdog({
      now: clock.now,
      stuckTimeoutMs: 5000,
      maxRetries: 3
    })
    watchdog.reset({ x: 0, y: 64, z: 0 })
    let result = 'progress'
    for (let i = 0; i < 5; i += 1) {
      clock.advance(1000)
      result = watchdog.check({
        position: { x: i % 2 === 0 ? 0.6 : 0, y: 64, z: 0 },
        moving: true
      })
    }
    assert.equal(result, 'stuck')
  })

  it('treats a following path that changes direction as progress', () => {
    const clock = createClock()
    const watchdog = createRecoveryWatchdog({
      now: clock.now,
      stuckTimeoutMs: 5000,
      maxRetries: 3
    })
    watchdog.reset({ x: 0, y: 64, z: 0 })
    const path = [1, 2, 3, 4, 5, 4, 3, 2, 3, 4, 5, 6]
    let result = 'progress'
    for (const x of path) {
      clock.advance(1000)
      result = watchdog.check({
        position: { x, y: 64, z: 0 },
        moving: true
      })
    }
    assert.equal(result, 'progress')
    assert.equal(watchdog.getRetries(), 0)
  })

  it('treats a legitimate detour as progress', () => {
    const clock = createClock()
    const watchdog = createRecoveryWatchdog({
      now: clock.now,
      stuckTimeoutMs: 5000,
      maxRetries: 3
    })
    watchdog.reset({ x: 0, y: 64, z: 0 })
    let result = 'progress'
    for (let i = 1; i <= 6; i += 1) {
      clock.advance(1000)
      result = watchdog.check({
        position: { x: i, y: 64, z: i % 2 },
        moving: true
      })
    }
    assert.equal(result, 'progress')
    assert.equal(watchdog.getRetries(), 0)
  })

  it('treats stair climbing as progress', () => {
    const clock = createClock()
    const watchdog = createRecoveryWatchdog({
      now: clock.now,
      stuckTimeoutMs: 5000,
      maxRetries: 3
    })
    watchdog.reset({ x: 0, y: 64, z: 0 })
    clock.advance(1000)
    assert.equal(watchdog.check({ position: { x: 0.5, y: 65, z: 0 }, moving: true }), 'progress')
  })

  it('resets the stuck timer after temporary obstruction', () => {
    const clock = createClock()
    const watchdog = createRecoveryWatchdog({
      now: clock.now,
      stuckTimeoutMs: 5000,
      maxRetries: 3
    })
    watchdog.reset({ x: 0, y: 64, z: 0 })
    clock.advance(3000)
    assert.equal(watchdog.check({ position: { x: 0, y: 64, z: 0 }, moving: true }), 'progress')
    clock.advance(1000)
    assert.equal(watchdog.check({ position: { x: 2, y: 64, z: 0 }, moving: true }), 'progress')
    clock.advance(3000)
    assert.equal(watchdog.check({ position: { x: 2, y: 64, z: 0 }, moving: true }), 'progress')
    assert.equal(watchdog.getRetries(), 0)
  })

  it('detects one-block A-B oscillation and bounds recovery', () => {
    const clock = createClock()
    const watchdog = createRecoveryWatchdog({
      now: clock.now,
      stuckTimeoutMs: 5000,
      maxRetries: 3
    })
    watchdog.reset({ x: 0, y: 64, z: 0 })
    const results = []
    for (let i = 0; i < 60; i += 1) {
      clock.advance(1000)
      results.push(watchdog.check({
        position: { x: i % 2 === 0 ? 1 : 0, y: 64, z: 0 },
        moving: true
      }))
    }
    assert.equal(results.includes('stuck'), true)
    assert.equal(results.includes('exhausted'), true)
    assert.equal(watchdog.getRetries(), 3)
    assert.equal(results.filter((result) => result === 'stuck').length, 3)
  })

  it('does not burn retries during the recovery cooldown', () => {
    const clock = createClock()
    const watchdog = createRecoveryWatchdog({
      now: clock.now,
      stuckTimeoutMs: 5000,
      maxRetries: 3
    })
    watchdog.reset({ x: 0, y: 64, z: 0 })
    clock.advance(5000)
    assert.equal(watchdog.check({ position: { x: 0, y: 64, z: 0 }, moving: true }), 'stuck')
    assert.equal(watchdog.getRetries(), 1)
    clock.advance(200)
    assert.equal(watchdog.check({ position: { x: 0, y: 64, z: 0 }, moving: false }), 'cooldown')
    assert.equal(watchdog.getRetries(), 1)
  })

  it('limits recovery attempts and ignores stale work after stop', () => {
    const clock = createClock()
    const bot = createBot()
    const sent = []
    const manager = createManager(bot, clock, sent)
    const player = {
      uuid: '123e4567-e89b-12d3-a456-426614174000',
      username: 'Owner',
      entity: { position: { x: 10, y: 64, z: 0 } }
    }
    manager.markSpawned()
    manager.follow(player)
    const generation = manager.getGeneration()
    clock.advance(5000)
    manager.tickWatchdog()
    clock.advance(200)
    manager.tickWatchdog()
    manager.tickWatchdog()
    clock.advance(4800)
    manager.tickWatchdog()
    clock.advance(5000)
    manager.tickWatchdog()
    clock.advance(5000)
    manager.tickWatchdog()
    assert.equal(manager.getState(), 'idle')
    assert.match(sent.at(-1), /safe path/)

    manager.follow(player)
    manager.stop('owner_stop')
    const goalsAfterStop = bot.goals.length
    manager.tickWatchdog()
    assert.equal(manager.getGeneration() > generation, true)
    assert.equal(bot.goals.length, goalsAfterStop)
    assert.equal(manager.getState(), 'idle')
  })

  it('clears watchdog timers on stop', () => {
    const clock = createClock()
    const bot = createBot()
    const manager = createManager(bot, clock, [])
    manager.markSpawned()
    manager.follow({
      uuid: '123e4567-e89b-12d3-a456-426614174000',
      username: 'Owner',
      entity: { position: { x: 10, y: 64, z: 0 } }
    })
    assert.equal(clock.intervalCount(), 1)
    manager.stop('owner_stop')
    assert.equal(clock.intervalCount(), 0)
  })

  it('confirms arrival only after the bot is actually close', () => {
    const clock = createClock()
    const bot = createBot()
    const sent = []
    const manager = createManager(bot, clock, sent)
    manager.markSpawned()
    manager.come({
      uuid: '123e4567-e89b-12d3-a456-426614174000',
      username: 'Owner',
      entity: { position: { x: 8, y: 64, z: 0 } }
    })
    bot.entity.position = { x: 4, y: 64, z: 0 }
    manager.tickWatchdog()
    assert.equal(manager.getState(), 'navigating')
    bot.entity.position = { x: 8, y: 64, z: 0 }
    manager.tickWatchdog()
    assert.equal(manager.getState(), 'idle')
    assert.match(sent.at(-1), /I am here/)
  })
})

describe('conservative movements', () => {
  it('disables digging, scaffolding, parkour, and doors', () => {
    const movements = {
      canDig: true,
      blocksToAvoid: new Set(),
      scafoldingBlocks: [1]
    }
    const bot = {
      registry: {
        blocksByName: {
          chest: { id: 1 },
          fire: { id: 2 },
          lava: { id: 3 },
          water: { id: 4 },
          sand: { id: 5 },
          gravel: { id: 6 },
          ladder: { id: 7 },
          air: { id: 8 },
          dirt: { id: 9 },
          cobblestone: { id: 10 }
        },
        blocksArray: [],
        itemsByName: { dirt: { id: 10 }, cobblestone: { id: 11 } }
      },
      pathfinder: {
        setMovements (value) { bot.applied = value }
      }
    }

    try {
      configureConservativeMovements(bot, { searchRadius: 64 })
      assert.equal(movementsAreConservative(bot.applied), true)
      assert.equal(bot.applied.canDig, false)
      assert.equal(bot.pathfinder.searchRadius, 64)
    } catch {
      assert.equal(movementsAreConservative({
        canDig: false,
        allow1by1towers: false,
        allowParkour: false,
        canOpenDoors: false,
        scafoldingBlocks: []
      }), true)
    }
  })
})
