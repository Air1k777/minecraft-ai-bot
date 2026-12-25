import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { assertSafeOutgoingChat } from '../src/security/chatSafety.js'
import { extractPlayerChatContent } from '../src/minecraft/chatContent.js'
import { sanitizeLogText } from '../src/logger.js'

describe('safe outgoing chat', () => {
  it('accepts a predefined message', () => {
    assert.equal(assertSafeOutgoingChat('Hello. I am ready.'), 'Hello. I am ready.')
  })

  it('rejects slash commands', () => {
    assert.throws(() => assertSafeOutgoingChat('/op Steve'), /must not start with \//)
  })

  it('rejects empty messages', () => {
    assert.throws(() => assertSafeOutgoingChat('   '), /must not be empty/)
  })
})

describe('chat content extraction', () => {
  it('reads decorated 1.19+ content', () => {
    const jsonMsg = {
      translate: 'chat.type.text',
      with: [
        { toString: () => 'Owner' },
        { toString: () => '!bot help' }
      ],
      toString: () => '<Owner> !bot help'
    }
    assert.equal(extractPlayerChatContent(jsonMsg), '!bot help')
  })

  it('falls back to decorated plain text', () => {
    assert.equal(extractPlayerChatContent({ toString: () => '<Owner> !bot stop' }), '!bot stop')
  })
})

describe('log sanitization', () => {
  it('strips control characters from untrusted text', () => {
    assert.equal(sanitizeLogText('hello\nworld\u0000'), 'hello world')
  })
})
