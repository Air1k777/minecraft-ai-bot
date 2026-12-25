import { assertSafeOutgoingChat } from '../security/chatSafety.js'

/**
 * Sends only predefined, sanitized public chat messages.
 *
 * @param {{ bot: { chat: Function }, logger: { warn: Function }, now?: () => number, minIntervalMs?: number }} options
 */
export function createChatActions (options) {
  const now = options.now ?? (() => Date.now())
  const minIntervalMs = options.minIntervalMs ?? 800
  let lastSentAt = 0

  return {
    /**
     * @param {string} message
     * @returns {boolean}
     */
    send (message) {
      const safeMessage = assertSafeOutgoingChat(message)
      const timestamp = now()
      if (timestamp - lastSentAt < minIntervalMs) {
        options.logger.warn('Skipped outgoing chat to prevent spam')
        return false
      }

      options.bot.chat(safeMessage)
      lastSentAt = timestamp
      return true
    }
  }
}
