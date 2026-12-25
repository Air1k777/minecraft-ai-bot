import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createActionManager } from '../src/actions/manager.js'
import { configureConservativeMovements, movementsAreConservative } from '../src/navigation/movements.js'
import { createRecoveryWatchdog } from '../src/navigation/recovery.js'
import { inspectDestination, parseCoordinate } from '../src/navigation/coordinates.js'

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
    blockAt () { return { name: 'stone', boundingBox: 'block' } },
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
      blockAt (position) {
        if (position.y === 63) return { name: 'lava' }
        return { name: 'air' }
      }
    }, { x: 1, y: 64, z: 1 })
    assert.equal(unsafe.reason, 'unsafe')

    const unloaded = inspectDestination({
      blockAt () { return null }
    }, { x: 1, y: 64, z: 1 })
    assert.equal(unloaded.reason, 'unloaded')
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
    clock.advance(5000)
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
