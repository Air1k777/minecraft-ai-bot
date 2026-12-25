import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createActionManager } from '../src/actions/manager.js'

function createFakeBot () {
  const goals = []
  const controls = []
  return {
    goals,
    controls,
    pathfinder: {
      setMovements () {},
      setGoal (goal) {
        goals.push(goal)
      }
    },
    clearControlStates () {
      controls.push('clear')
    },
    setControlState (name, value) {
      controls.push([name, value])
    },
    async lookAt () {},
    registry: {
      blocksByName: {
        chest: { id: 1 },
        fire: { id: 2 },
        lava: { id: 3 },
        water: { id: 4 },
        sand: { id: 5 },
        gravel: { id: 6 },
        ladder: { id: 7 },
        air: { id: 8 }
      },
      blocksArray: [],
      itemsByName: {
        dirt: { id: 10 },
        cobblestone: { id: 11 }
      }
    }
  }
}

describe('action management', () => {
  it('stops movement and is idempotent', () => {
    const bot = createFakeBot()
    const sent = []
    const manager = createActionManager({
      bot,
      logger: { action () {}, warn () {}, info () {} },
      chat: { send (message) { sent.push(message) } },
      configureMovements () {}
    })

    manager.markSpawned()
    manager.stop('first')
    manager.stop('second')
    assert.equal(manager.getState(), 'idle')
    assert.equal(manager.getCurrentAction(), 'none')
    assert.equal(bot.goals.at(-1), null)
  })

  it('prevents duplicate follow goals for the same player', () => {
    const bot = createFakeBot()
    const sent = []
    const manager = createActionManager({
      bot,
      logger: { action () {}, warn () {}, info () {} },
      chat: { send (message) { sent.push(message) } },
      configureMovements () {}
    })
    const player = {
      uuid: '123e4567-e89b-12d3-a456-426614174000',
      username: 'Owner',
      entity: { position: { x: 0, y: 64, z: 0, floored () { return this } } }
    }

    manager.markSpawned()
    manager.follow(player)
    const goalsAfterFirstFollow = bot.goals.length
    manager.follow(player)
    assert.equal(manager.getState(), 'following')
    assert.equal(bot.goals.length, goalsAfterFirstFollow)
    assert.match(sent.at(-1), /already following/)
  })

  it('cancels following when the target disappears', () => {
    const bot = createFakeBot()
    const sent = []
    const manager = createActionManager({
      bot,
      logger: { action () {}, warn () {}, info () {} },
      chat: { send (message) { sent.push(message) } },
      configureMovements () {}
    })
    const player = {
      uuid: '123e4567-e89b-12d3-a456-426614174000',
      username: 'Owner',
      entity: { position: { x: 0, y: 64, z: 0, floored () { return this } } }
    }

    manager.markSpawned()
    manager.follow(player)
    const lost = manager.handleTargetLost(player.uuid)
    assert.equal(lost, true)
    assert.equal(manager.getState(), 'idle')
    assert.equal(manager.getFollowTargetUuid(), null)
    assert.match(sent.at(-1), /no longer see you/)
  })

  it('clears action state on disconnect', () => {
    const bot = createFakeBot()
    const manager = createActionManager({
      bot,
      logger: { action () {}, warn () {}, info () {} },
      chat: { send () {} },
      configureMovements () {}
    })
    manager.markSpawned()
    manager.markDisconnected()
    assert.equal(manager.getState(), 'disconnected')
    assert.equal(manager.getCurrentAction(), 'none')
  })
})
