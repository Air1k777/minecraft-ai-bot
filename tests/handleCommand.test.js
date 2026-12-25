import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createCommandHandler } from '../src/commands/handleCommand.js'
import { createRateLimiter } from '../src/security/rateLimit.js'

const ownerUuid = '123e4567-e89b-12d3-a456-426614174000'
const strangerUuid = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'

function createHarness (overrides = {}) {
  const sent = []
  const calls = []
  const bot = {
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
    },
    ...overrides.bot
  }

  const actions = {
    getState: () => 'idle',
    getCurrentAction: () => 'none',
    jump: async () => { calls.push('jump') },
    look: async () => { calls.push('look') },
    follow: () => { calls.push('follow') },
    stop: () => { calls.push('stop') },
    ...overrides.actions
  }

  const handler = createCommandHandler({
    config: { ownerUuid, commandPrefix: '!bot' },
    logger: { warn () {}, info () {}, debug () {} },
    rateLimiter: overrides.rateLimiter ?? createRateLimiter({ max: 10, windowMs: 1000 }),
    chat: { send (message) { sent.push(message); return true } },
    actions,
    bot
  })

  return { handler, sent, calls, bot }
}

describe('command handling', () => {
  it('executes a verified owner command', async () => {
    const { handler, calls } = createHarness()
    const result = await handler({ senderUuid: ownerUuid, message: '!bot follow', verified: true })
    assert.equal(result.reason, 'follow')
    assert.deepEqual(calls, ['follow'])
  })

  it('rejects unknown commands from the owner', async () => {
    const { handler, sent } = createHarness()
    const result = await handler({ senderUuid: ownerUuid, message: '!bot explode', verified: true })
    assert.equal(result.reason, 'unknown_command')
    assert.match(sent[0], /Unknown command/)
  })

  it('rejects unauthorized commands without executing actions', async () => {
    const { handler, calls, sent } = createHarness()
    const result = await handler({ senderUuid: strangerUuid, message: '!bot follow', verified: true })
    assert.equal(result.reason, 'unauthorized_uuid')
    assert.deepEqual(calls, [])
    assert.deepEqual(sent, [])
  })

  it('rejects commands that lack a sender UUID', async () => {
    const { handler, calls } = createHarness()
    const result = await handler({ senderUuid: null, message: '!bot jump', verified: true })
    assert.equal(result.reason, 'missing_sender_uuid')
    assert.deepEqual(calls, [])
  })

  it('rejects malformed commands', async () => {
    const { handler, sent } = createHarness()
    const result = await handler({ senderUuid: ownerUuid, message: '!bot', verified: true })
    assert.equal(result.reason, 'missing_command')
    assert.match(sent[0], /Malformed command/)
  })

  it('rate limits ordinary commands', async () => {
    const { handler, sent } = createHarness({
      rateLimiter: createRateLimiter({ max: 1, windowMs: 5000 })
    })
    await handler({ senderUuid: ownerUuid, message: '!bot hello', verified: true })
    const second = await handler({ senderUuid: ownerUuid, message: '!bot hello', verified: true })
    assert.equal(second.reason, 'rate_limited')
    assert.match(sent.at(-1), /Please wait/)
  })

  it('does not rate limit emergency stop', async () => {
    const { handler, calls } = createHarness({
      rateLimiter: createRateLimiter({ max: 1, windowMs: 5000 })
    })
    await handler({ senderUuid: ownerUuid, message: '!bot hello', verified: true })
    const stop = await handler({ senderUuid: ownerUuid, message: '!bot stop', verified: true })
    assert.equal(stop.reason, 'stop')
    assert.deepEqual(calls, ['stop'])
  })

  it('rejects unverified owner commands including emergency stop', async () => {
    const { handler, calls } = createHarness()
    const result = await handler({ senderUuid: ownerUuid, message: '!bot stop', verified: false })
    assert.equal(result.reason, 'unverified')
    assert.deepEqual(calls, [])
  })

  it('rejects commands with missing verification status', async () => {
    const { handler, calls } = createHarness()
    const result = await handler({ senderUuid: ownerUuid, message: '!bot follow' })
    assert.equal(result.reason, 'missing_verification')
    assert.deepEqual(calls, [])
  })

  it('rejects an invalid sender UUID even when verified', async () => {
    const { handler, calls } = createHarness()
    const result = await handler({ senderUuid: 'not-a-uuid', message: '!bot hello', verified: true })
    assert.equal(result.reason, 'invalid_sender_uuid')
    assert.deepEqual(calls, [])
  })

  it('allows a verified owner emergency stop', async () => {
    const { handler, calls } = createHarness()
    const result = await handler({ senderUuid: ownerUuid, message: '!bot stop', verified: true })
    assert.equal(result.reason, 'stop')
    assert.deepEqual(calls, ['stop'])
  })

  it('ignores the bot own messages', async () => {
    const { handler, calls } = createHarness()
    const result = await handler({
      senderUuid: '999e4567-e89b-12d3-a456-426614174000',
      message: '!bot stop',
      verified: true
    })
    assert.equal(result.reason, 'own_message')
    assert.deepEqual(calls, [])
  })
})
