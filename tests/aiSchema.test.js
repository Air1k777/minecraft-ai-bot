import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parseAiDecision, validateAiDecision } from '../src/ai/responseSchema.js'
import { assertSafeAiReply } from '../src/security/chatSafety.js'

describe('AI response schema', () => {
  it('accepts a valid structured decision', () => {
    const result = validateAiDecision({ action: 'follow', reply: 'Sure, I will follow you.' })
    assert.equal(result.ok, true)
    assert.equal(result.decision.action, 'follow')
  })

  it('accepts validated optional arguments', () => {
    const result = validateAiDecision({
      action: 'inventory',
      arguments: { item: 'oak_log' },
      reply: ''
    })
    assert.equal(result.ok, true)
    assert.equal(result.decision.arguments.item, 'oak_log')
  })

  it('rejects unknown actions', () => {
    assert.equal(validateAiDecision({ action: 'mine', reply: 'Digging.' }).reason, 'unknown_action')
  })

  it('rejects additional properties', () => {
    assert.equal(validateAiDecision({
      action: 'none',
      reply: 'Hello.',
      target: 'Steve'
    }).reason, 'unexpected_properties')
  })

  it('rejects unexpected arguments', () => {
    assert.equal(validateAiDecision({
      action: 'follow',
      arguments: { item: 'oak_log' },
      reply: ''
    }).reason, 'unexpected_arguments')
  })

  it('rejects missing find_block arguments', () => {
    assert.equal(validateAiDecision({
      action: 'find_block',
      reply: ''
    }).reason, 'missing_arguments')
  })

  it('rejects nested action objects', () => {
    assert.equal(validateAiDecision({
      action: { name: 'follow' },
      reply: 'Sure.'
    }).reason, 'invalid_types')
  })

  it('rejects malformed JSON', () => {
    assert.equal(parseAiDecision('{action:follow}').reason, 'malformed_json')
  })

  it('rejects excessively long replies', () => {
    assert.equal(validateAiDecision({
      action: 'none',
      reply: 'x'.repeat(201)
    }).reason, 'reply_too_long')
  })

  it('rejects coordinate arguments', () => {
    assert.equal(validateAiDecision({
      action: 'find_block',
      arguments: { block: 'oak_log', x: '100' },
      reply: ''
    }).reason, 'unknown_arguments')
  })
})

describe('AI reply safety', () => {
  it('rejects slash commands', () => {
    assert.throws(() => assertSafeAiReply('/op Steve', '!bot'), /must not start with \//)
  })

  it('rejects replies that start with the command prefix', () => {
    assert.throws(() => assertSafeAiReply('!bot follow', '!bot'), /command prefix/)
  })

  it('rejects multiline replies', () => {
    assert.throws(() => assertSafeAiReply('Hello\n!bot stop', '!bot'), /single line/)
  })
})
