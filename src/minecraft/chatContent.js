/**
 * Extracts the player-authored portion of a Mineflayer chat message.
 * Decorated 1.19+ chat uses `chat.type.text` with sender and content parameters.
 *
 * @param {{ translate?: string, with?: Array<{ toString: Function }>, unsigned?: object, toString?: Function } | null} jsonMsg
 * @returns {string}
 */
export function extractPlayerChatContent (jsonMsg) {
  if (!jsonMsg) {
    return ''
  }

  if (jsonMsg.unsigned) {
    const unsigned = extractPlayerChatContent(jsonMsg.unsigned)
    if (unsigned) {
      return unsigned
    }
  }

  if (jsonMsg.translate === 'chat.type.text' && Array.isArray(jsonMsg.with) && jsonMsg.with.length >= 2) {
    return String(jsonMsg.with[jsonMsg.with.length - 1]?.toString?.() ?? '').trim()
  }

  const text = String(jsonMsg.toString?.() ?? '').trim()
  const decorated = text.match(/^<[^>\n]{1,32}>\s+(.*)$/)
  if (decorated) {
    return decorated[1].trim()
  }

  return text
}
