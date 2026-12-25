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

/**
 * Validates a model-generated public chat reply.
 * The reply must not become a slash command, a second chat line, or a bot command.
 *
 * @param {unknown} message
 * @param {string} commandPrefix
 * @param {number} [maxLength]
 * @returns {string}
 */
export function assertSafeAiReply (message, commandPrefix, maxLength = 200) {
  if (typeof message !== 'string') {
    throw new Error('AI reply must be a string.')
  }
  if (/[\r\n]/.test(message)) {
    throw new Error('AI reply must be a single line.')
  }

  const cleaned = assertSafeOutgoingChat(message)
  if (cleaned.length > maxLength) {
    throw new Error('AI reply exceeds the safe length limit.')
  }
  if (cleaned.toLowerCase().startsWith(String(commandPrefix).toLowerCase())) {
    throw new Error('AI reply must not start with the command prefix.')
  }

  return cleaned
}
