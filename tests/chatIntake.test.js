import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { inspectIncomingChat } from '../src/minecraft/chatIntake.js'
import { createCommandHandler } from '../src/commands/handleCommand.js'
import { createRateLimiter } from '../src/security/rateLimit.js'

const ownerUuid = '123e4567-e89b-12d3-a456-426614174000'
const strangerUuid = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'

function signedMessage (text, unsignedText) {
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

describe('chat intake verification', () => {
  it('accepts verified owner signed content', () => {
    const result = inspectIncomingChat({
      jsonMsg: signedMessage('!bot follow'),
      position: 'chat',
      senderUuid: ownerUuid,
      verified: true
    })
    assert.equal(result.accepted, true)
    assert.equal(result.message, '!bot follow')
  })

  it('rejects unverified owner messages', () => {
    const result = inspectIncomingChat({
      jsonMsg: signedMessage('!bot follow'),
      position: 'chat',
      senderUuid: ownerUuid,
      verified: false
    })
    assert.equal(result.accepted, false)
    assert.equal(result.reason, 'unverified')
  })

  it('rejects missing verification status', () => {
    const result = inspectIncomingChat({
      jsonMsg: signedMessage('!bot follow'),
      position: 'chat',
      senderUuid: ownerUuid
    })
    assert.equal(result.accepted, false)
    assert.equal(result.reason, 'missing_verification')
  })

  it('does not treat unsigned replacement content as the command', async () => {
    const inspection = inspectIncomingChat({
      jsonMsg: signedMessage('hello', '!bot follow'),
      position: 'chat',
      senderUuid: ownerUuid,
      verified: false
    })
    assert.equal(inspection.accepted, false)
    assert.equal(inspection.message, 'hello')
    assert.equal(inspection.reason, 'signed_unsigned_disagreement')

    const { handler, calls } = createHandler()
    if (inspection.accepted) {
      await handler(inspection)
    }
    assert.deepEqual(calls, [])
  })

  it('rejects signed and unsigned content disagreement even if marked verified', () => {
    const result = inspectIncomingChat({
      jsonMsg: signedMessage('hello', '!bot follow'),
      position: 'chat',
      senderUuid: ownerUuid,
      verified: true
    })
    assert.equal(result.accepted, false)
    assert.equal(result.reason, 'signed_unsigned_disagreement')
  })

  it('rejects system messages', () => {
    const result = inspectIncomingChat({
      jsonMsg: signedMessage('!bot follow'),
      position: 'system',
      senderUuid: ownerUuid,
      verified: true
    })
    assert.equal(result.accepted, false)
    assert.equal(result.reason, 'system_or_non_chat')
  })

  it('keeps unauthorized verified messages from executing after intake', async () => {
    const inspection = inspectIncomingChat({
      jsonMsg: signedMessage('!bot follow'),
      position: 'chat',
      senderUuid: strangerUuid,
      verified: true
    })
    assert.equal(inspection.accepted, true)

    const { handler, calls } = createHandler()
    const result = await handler(inspection)
    assert.equal(result.reason, 'unauthorized_uuid')
    assert.deepEqual(calls, [])
  })

  it('rejects missing sender UUID after verified intake reaches authorization', async () => {
    const inspection = inspectIncomingChat({
      jsonMsg: signedMessage('!bot jump'),
      position: 'chat',
      senderUuid: null,
      verified: true
    })
    const { handler, calls } = createHandler()
    const result = await handler(inspection)
    assert.equal(result.reason, 'missing_sender_uuid')
    assert.deepEqual(calls, [])
  })

  it('rejects invalid sender UUID after verified intake reaches authorization', async () => {
    const inspection = inspectIncomingChat({
      jsonMsg: signedMessage('!bot hello'),
      position: 'chat',
      senderUuid: 'bad-uuid',
      verified: true
    })
    const { handler, calls } = createHandler()
    const result = await handler(inspection)
    assert.equal(result.reason, 'invalid_sender_uuid')
    assert.deepEqual(calls, [])
  })

  it('requires verification for emergency stop', async () => {
    const inspection = inspectIncomingChat({
      jsonMsg: signedMessage('!bot stop'),
      position: 'chat',
      senderUuid: ownerUuid,
      verified: false
    })
    assert.equal(inspection.accepted, false)

    const { handler, calls } = createHandler()
    const result = await handler({
      senderUuid: ownerUuid,
      message: '!bot stop',
      verified: false
    })
    assert.equal(result.reason, 'unverified')
    assert.deepEqual(calls, [])
  })
})
