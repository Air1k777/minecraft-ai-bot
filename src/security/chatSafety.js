const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g
const MAX_CHAT_LENGTH = 256

/**
 * Validates bot-generated outgoing chat.
 * Slash-prefixed messages are rejected so they cannot become server commands.
 *
 * @param {unknown} message
 * @returns {string}
 */
export function assertSafeOutgoingChat (message) {
  if (typeof message !== 'string') {
    throw new Error('Outgoing chat must be a string.')
  }

  const cleaned = message.replace(CONTROL_CHARS, '').trim()
  if (!cleaned) {
    throw new Error('Outgoing chat must not be empty.')
  }
  if (cleaned.startsWith('/')) {
    throw new Error('Outgoing chat must not start with /.')
  }
  if (cleaned.length > MAX_CHAT_LENGTH) {
    throw new Error('Outgoing chat exceeds the safe length limit.')
  }

  return cleaned
}
