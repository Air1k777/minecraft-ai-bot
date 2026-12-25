import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parseCommand } from '../src/commands/parseCommand.js'

describe('command parsing', () => {
  it('ignores unrelated conversation', () => {
    assert.deepEqual(parseCommand('hello there', '!bot'), { kind: 'ignore' })
  })

  it('ignores prefixes that are only a partial match', () => {
    assert.deepEqual(parseCommand('!botany help', '!bot'), { kind: 'ignore' })
  })

  it('parses a valid command', () => {
    assert.deepEqual(parseCommand('!bot follow', '!bot'), { kind: 'command', name: 'follow' })
  })

  it('rejects a missing command name', () => {
    assert.deepEqual(parseCommand('!bot', '!bot'), { kind: 'malformed', reason: 'missing_command' })
  })

  it('rejects unexpected arguments', () => {
    assert.deepEqual(parseCommand('!bot follow Steve', '!bot'), {
      kind: 'malformed',
      reason: 'unexpected_arguments'
    })
  })

  it('rejects malformed command names', () => {
    assert.deepEqual(parseCommand('!bot follow!', '!bot'), {
      kind: 'malformed',
      reason: 'invalid_command_name'
    })
  })
})
