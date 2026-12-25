/**
 * Returns the text after the command prefix, or null when the message is not addressed to the bot.
 * @param {unknown} message
 * @param {string} prefix
 * @returns {string | null}
 */
export function extractPrefixedText (message, prefix) {
  if (typeof message !== 'string') {
    return null
  }

  const text = message.trim()
  if (!text.startsWith(prefix)) {
    return null
  }

  const remainder = text.slice(prefix.length)
  if (remainder.length > 0 && !remainder.startsWith(' ')) {
    return null
  }

  return remainder.trim()
}

/**
 * Parses a prefixed application command from untrusted chat text.
 *
 * @param {unknown} message
 * @param {string} prefix
 * @returns {{ kind: 'ignore' } | { kind: 'malformed', reason: string } | { kind: 'command', name: string }}
 */
export function parseCommand (message, prefix) {
  if (typeof message !== 'string') {
    return { kind: 'ignore' }
  }

  const text = message.trim()
  if (!text.startsWith(prefix)) {
    return { kind: 'ignore' }
  }

  const remainder = text.slice(prefix.length)
  if (remainder.length > 0 && !remainder.startsWith(' ')) {
    return { kind: 'ignore' }
  }

  const parts = remainder.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) {
    return { kind: 'malformed', reason: 'missing_command' }
  }
  if (parts.length > 1) {
    return { kind: 'malformed', reason: 'unexpected_arguments' }
  }

  const name = parts[0].toLowerCase()
  if (!/^[a-z]+$/.test(name)) {
    return { kind: 'malformed', reason: 'invalid_command_name' }
  }

  return { kind: 'command', name }
}
