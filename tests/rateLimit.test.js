import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRateLimiter } from '../src/security/rateLimit.js'
import { isRateLimitExempt } from '../src/security/permissions.js'

describe('rate limiting', () => {
  it('allows requests up to the configured maximum', () => {
    let now = 0
    const limiter = createRateLimiter({ windowMs: 1000, max: 2, now: () => now })
    assert.equal(limiter.allow('owner'), true)
    assert.equal(limiter.allow('owner'), true)
    assert.equal(limiter.allow('owner'), false)
  })

  it('resets after the window elapses', () => {
    let now = 0
    const limiter = createRateLimiter({ windowMs: 1000, max: 1, now: () => now })
    assert.equal(limiter.allow('owner'), true)
    now = 1001
    assert.equal(limiter.allow('owner'), true)
  })

  it('exempts emergency stop from ordinary rate limits', () => {
    assert.equal(isRateLimitExempt('stop'), true)
    assert.equal(isRateLimitExempt('follow'), false)
  })
})
