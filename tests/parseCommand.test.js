import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parseCommand } from '../src/commands/parseCommand.js'
import { isValidDirectArgs } from '../src/security/permissions.js'

describe('command parsing', () => {
  it('ignores unrelated conversation', () => {
    assert.deepEqual(parseCommand('hello there', '!bot'), { kind: 'ignore' })
  })

  it('ignores prefixes that are only a partial match', () => {
    assert.deepEqual(parseCommand('!botany help', '!bot'), { kind: 'ignore' })
  })

  it('parses a valid command', () => {
    assert.deepEqual(parseCommand('!bot follow', '!bot'), { kind: 'command', name: 'follow', args: [] })
  })

  it('parses command arguments for later validation', () => {
    assert.deepEqual(parseCommand('!bot inventory oak_log', '!bot'), {
      kind: 'command',
      name: 'inventory',
      args: ['oak_log']
    })
  })

  it('rejects a missing command name', () => {
    assert.deepEqual(parseCommand('!bot', '!bot'), { kind: 'malformed', reason: 'missing_command' })
  })

  it('rejects malformed command names', () => {
    assert.deepEqual(parseCommand('!bot follow!', '!bot'), {
      kind: 'malformed',
      reason: 'invalid_command_name'
    })
  })

  it('accepts only approved direct argument shapes', () => {
    assert.equal(isValidDirectArgs('follow', []), true)
    assert.equal(isValidDirectArgs('follow', ['Steve']), false)
    assert.equal(isValidDirectArgs('goto', ['100', '64', '-200']), true)
    assert.equal(isValidDirectArgs('goto', ['100', '64']), false)
    assert.equal(isValidDirectArgs('find', ['oak_log']), true)
    assert.equal(isValidDirectArgs('come', ['with', 'me']), false)
  })
})
