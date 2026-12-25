import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { inspectIncomingChat } from '../src/minecraft/chatIntake.js'
import { registerBotEvents } from '../src/minecraft/events.js'
import { createCommandHandler } from '../src/commands/handleCommand.js'
import { createRateLimiter } from '../src/security/rateLimit.js'

const ownerUuid = '123e4567-e89b-12d3-a456-426614174000'
const strangerUuid = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'

function playerMessage (text, unsignedText) {
  const jsonMsg = {
    text,
    toString: () => text
  }
  if (unsignedText !== undefined) {
    jsonMsg.unsigned = {
      text: unsignedText,
      toString: () => unsignedText
    }
  }
  return jsonMsg
}

function createHandler () {
  const calls = []
  const handler = createCommandHandler({
    config: { ownerUuid, commandPrefix: '!bot' },
    logger: { warn () {}, info () {}, debug () {} },
    rateLimiter: createRateLimiter({ max: 10, windowMs: 1000 }),
    chat: { send () { return true } },
    actions: {
      getState: () => 'idle',
      getCurrentAction: () => 'none',
      jump: async () => { calls.push('jump') },
      look: async () => { calls.push('look') },
      follow: () => { calls.push('follow') },
      stop: () => { calls.push('stop') }
    },
    bot: {
      username: 'BotAccount',
      uuid: '999e4567-e89b-12d3-a456-426614174000',
      health: 20,
      food: 18,
      players: {
        Owner: {
          uuid: ownerUuid,
          username: 'Owner',
          entity: { position: { x: 1, y: 64, z: 1 } }
        }
      }
    }
  })
  return { handler, calls }
}

describe('chat intake', () => {
  it('accepts owner player chat content', () => {
    const result = inspectIncomingChat({
      jsonMsg: playerMessage('!bot follow'),
      position: 'chat',
      senderUuid: ownerUuid
    })
    assert.equal(result.accepted, true)
    assert.equal(result.message, '!bot follow')
  })

  it('executes the original owner command when LPC adds unsigned formatting', async () => {
    const inspection = inspectIncomingChat({
      jsonMsg: playerMessage('!bot follow', '[Admin] Lv.25 PlayerName » !bot follow'),
      position: 'chat',
      senderUuid: ownerUuid
    })
    assert.equal(inspection.accepted, true)
    assert.equal(inspection.message, '!bot follow')

    const { handler, calls } = createHandler()
    const result = await handler(inspection)
    assert.equal(result.reason, 'follow')
    assert.deepEqual(calls, ['follow'])
  })

  it('does not execute a command injected only into unsigned decorations', async () => {
    const inspection = inspectIncomingChat({
      jsonMsg: playerMessage('Hello', '!bot follow'),
      position: 'chat',
      senderUuid: ownerUuid
    })
    assert.equal(inspection.accepted, true)
    assert.equal(inspection.message, 'Hello')

    const { handler, calls } = createHandler()
    const result = await handler(inspection)
    assert.equal(result.handled, false)
    assert.deepEqual(calls, [])
  })

  it('rejects system messages', () => {
    const result = inspectIncomingChat({
      jsonMsg: playerMessage('!bot follow'),
      position: 'system',
      senderUuid: ownerUuid
    })
    assert.equal(result.accepted, false)
    assert.equal(result.reason, 'system_or_non_chat')
  })

  it('rejects chat when original player content is unavailable', () => {
    const result = inspectIncomingChat({
      jsonMsg: { toString: () => '<Owner> !bot stop' },
      position: 'chat',
      senderUuid: ownerUuid
    })
    assert.equal(result.accepted, false)
    assert.equal(result.reason, 'missing_player_content')
  })

  it('keeps unauthorized messages from executing after intake', async () => {
    const inspection = inspectIncomingChat({
      jsonMsg: playerMessage('!bot follow'),
      position: 'chat',
      senderUuid: strangerUuid
    })
    assert.equal(inspection.accepted, true)

    const { handler, calls } = createHandler()
    const result = await handler(inspection)
    assert.equal(result.reason, 'unauthorized_uuid')
    assert.deepEqual(calls, [])
  })

  it('rejects missing sender UUID after intake reaches authorization', async () => {
    const inspection = inspectIncomingChat({
      jsonMsg: playerMessage('!bot jump'),
      position: 'chat',
      senderUuid: null
    })
    const { handler, calls } = createHandler()
    const result = await handler(inspection)
    assert.equal(result.reason, 'missing_sender_uuid')
    assert.deepEqual(calls, [])
  })

  it('rejects invalid sender UUID after intake reaches authorization', async () => {
    const inspection = inspectIncomingChat({
      jsonMsg: playerMessage('!bot hello'),
      position: 'chat',
      senderUuid: 'bad-uuid'
    })
    const { handler, calls } = createHandler()
    const result = await handler(inspection)
    assert.equal(result.reason, 'invalid_sender_uuid')
    assert.deepEqual(calls, [])
  })

  it('dispatches one command for one Mineflayer message event', async () => {
    const bot = new EventEmitter()
    bot.players = {}
    const received = []
    const actions = {
      markSpawned () {},
      markDisconnected () {},
      stop () {},
      handleTargetLost () {}
    }

    registerBotEvents({
      bot,
      logger: { info () {}, warn () {}, error () {}, chat () {} },
      actions,
      commandPrefix: '!bot',
      onChat (event) {
        received.push(event)
      }
    })

    bot.emit('message', playerMessage('!bot follow', '[Admin] Lv.25 PlayerName » !bot follow'), 'chat', ownerUuid, false)
    bot.emit('messagestr', '!bot follow', 'chat', playerMessage('!bot follow'), ownerUuid, false)

    assert.equal(received.length, 1)
    assert.equal(received[0].message, '!bot follow')
    assert.equal(received[0].senderUuid, ownerUuid)
  })
})
