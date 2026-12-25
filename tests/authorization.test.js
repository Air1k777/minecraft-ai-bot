import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { authorizeSender } from '../src/security/authorization.js'

const owner = '123e4567-e89b-12d3-a456-426614174000'

describe('authorization', () => {
  it('allows the configured owner UUID', () => {
    assert.deepEqual(authorizeSender(owner, owner), { allowed: true, reason: 'authorized' })
  })

  it('allows an undashed sender UUID for the same owner', () => {
    assert.equal(authorizeSender('123e4567e89b12d3a456426614174000', owner).allowed, true)
  })

  it('rejects a missing sender UUID', () => {
    assert.deepEqual(authorizeSender(null, owner), { allowed: false, reason: 'missing_sender_uuid' })
  })

  it('rejects an invalid sender UUID', () => {
    assert.deepEqual(authorizeSender('not-a-uuid', owner), { allowed: false, reason: 'invalid_sender_uuid' })
  })

  it('rejects an unrecognized player', () => {
    assert.deepEqual(
      authorizeSender('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', owner),
      { allowed: false, reason: 'unauthorized_uuid' }
    )
  })

  it('fails closed when the owner is not configured', () => {
    assert.deepEqual(authorizeSender(owner, null), { allowed: false, reason: 'owner_not_configured' })
  })
})
