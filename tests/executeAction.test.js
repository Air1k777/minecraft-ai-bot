import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createActionManager } from '../src/actions/manager.js'
import { executeApprovedAction } from '../src/actions/executeAction.js'

const ownerUuid = '123e4567-e89b-12d3-a456-426614174000'

function requireVec3 (position) {
  if (!position || typeof position.floored !== 'function') {
    throw new TypeError('pos.floored is not a function')
  }
  return position.floored()
}

function createClock () {
  return {
    timers: {
      setTimeout () { return 1 },
      clearTimeout () {},
      setInterval () { return 2 },
      clearInterval () {}
    }
  }
}

function createBot (overrides = {}) {
  return {
    entity: { position: { x: 0.5, y: 64, z: 0.5 } },
    game: { minY: -64, height: 384 },
    players: {
      Owner: {
        uuid: ownerUuid,
        username: 'Owner',
        entity: { position: { x: 8, y: 64, z: 0, offset () { return this } } }
      }
    },
    pathfinder: {
      setMovements () {},
      setGoal () {},
      isMoving () { return true }
    },
    clearControlStates () {},
    setControlState () {},
    async lookAt () {},
    on () {},
    removeListener () {},
    blockAt (position) {
      const pos = requireVec3(position)
      if (pos.y <= 63) {
        return { name: 'stone', boundingBox: 'block', shapes: [[0, 0, 0, 1, 1, 1]] }
      }
      return { name: 'air', boundingBox: 'empty', shapes: [] }
    },
    ...overrides
  }
}

function createDeps (bot, sent, actionOverrides = {}) {
  const clock = createClock()
  const actions = createActionManager({
    bot,
    logger: { action () {}, warn () {}, info () {}, debug () {}, navigation () {} },
    chat: { send (message) { sent.push(message) } },
    configureMovements () {},
    timers: clock.timers,
    config: {
      navigationMaxDistance: 64,
      navigationTimeoutMs: 60000,
      navigationStuckTimeoutMs: 5000,
      navigationMaxRetries: 3
    }
  })
  actions.markSpawned()
  return {
    bot,
    actions: { ...actions, ...actionOverrides },
    chat: { send (message) { sent.push(message) } },
    logger: { observation () {}, info () {}, warn () {} },
    config: { ownerUuid, commandPrefix: '!bot' }
  }
}

describe('approved action results', () => {
  it('reports jump rejection from the action manager', async () => {
    const sent = []
    const deps = createDeps(createBot(), sent, {
      jump: async () => false
    })
    const result = await executeApprovedAction(deps, { name: 'jump' })
    assert.equal(result.ok, false)
    assert.equal(result.accepted, false)
    assert.equal(result.reason, 'jump_unavailable')
    assert.equal(sent.includes('Jumping.'), false)
  })

  it('reports look rejection from the action manager', async () => {
    const sent = []
    const deps = createDeps(createBot(), sent, {
      look: async () => false
    })
    const result = await executeApprovedAction(deps, { name: 'look' })
    assert.equal(result.ok, false)
    assert.equal(result.reason, 'look_unavailable')
  })

  it('reports follow rejection from the action manager', async () => {
    const sent = []
    const deps = createDeps(createBot(), sent, {
      follow: () => false
    })
    const result = await executeApprovedAction(deps, { name: 'follow' })
    assert.equal(result.ok, false)
    assert.equal(result.accepted, false)
    assert.equal(result.completed, false)
  })

  it('treats started goto as accepted but not completed', async () => {
    const sent = []
    const bot = createBot()
    const deps = createDeps(bot, sent)
    const result = await executeApprovedAction(deps, { name: 'goto', args: ['4', '64', '0'] })
    assert.equal(result.ok, true)
    assert.equal(result.accepted, true)
    assert.equal(result.completed, false)
    assert.equal(result.reason, 'goto')
    assert.equal(deps.actions.getState(), 'navigating')
  })

  it('treats already reached goto as completed', async () => {
    const sent = []
    const bot = createBot({
      entity: { position: { x: 4.2, y: 64, z: 0.2 } }
    })
    const deps = createDeps(bot, sent)
    const result = await executeApprovedAction(deps, { name: 'goto', args: ['4', '64', '0'] })
    assert.equal(result.ok, true)
    assert.equal(result.completed, true)
    assert.match(sent.at(-1), /already there/)
  })

  it('propagates unreachable or unsafe goto rejection', async () => {
    const sent = []
    const bot = createBot({
      blockAt (position) {
        requireVec3(position)
        return { name: 'stone', boundingBox: 'block', shapes: [[0, 0, 0, 1, 1, 1]] }
      }
    })
    const deps = createDeps(bot, sent)
    const result = await executeApprovedAction(deps, { name: 'goto', args: ['4', '64', '0'] })
    assert.equal(result.ok, false)
    assert.equal(result.reason, 'goto_rejected')
    assert.equal(result.accepted, false)
    assert.match(sent.at(-1), /not safe/)
  })

  it('reports come rejection when the owner is too far away', async () => {
    const sent = []
    const bot = createBot({
      players: {
        Owner: {
          uuid: ownerUuid,
          username: 'Owner',
          entity: { position: { x: 200, y: 64, z: 0 } }
        }
      }
    })
    const deps = createDeps(bot, sent)
    const result = await executeApprovedAction(deps, { name: 'come' })
    assert.equal(result.ok, false)
    assert.equal(result.reason, 'come_unavailable')
  })

  it('keeps stop successful and completed', async () => {
    const sent = []
    const deps = createDeps(createBot(), sent)
    const result = await executeApprovedAction(deps, { name: 'stop', source: 'direct' })
    assert.equal(result.ok, true)
    assert.equal(result.accepted, true)
    assert.equal(result.completed, true)
  })
})
