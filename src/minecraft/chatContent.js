/**
 * Reads original player-authored text from a ChatMessage-like object.
 * Unsigned replacement content and decorated display names are ignored.
 *
 * @param {{ translate?: string, with?: Array<{ toString?: Function }>, text?: unknown, toString?: Function } | null} jsonMsg
 * @returns {string}
 */
function readPlayerText (jsonMsg) {
  if (!jsonMsg) {
    return ''
  }

  if (jsonMsg.translate === 'chat.type.text' && Array.isArray(jsonMsg.with) && jsonMsg.with.length >= 2) {
    return String(jsonMsg.with[jsonMsg.with.length - 1]?.toString?.() ?? '').trim()
  }

  if (typeof jsonMsg.text === 'string' || typeof jsonMsg.text === 'number') {
    return String(jsonMsg.text).trim()
  }

  const text = String(jsonMsg.toString?.() ?? '').trim()
  if (/^<[^>\n]{1,32}>\s+/.test(text)) {
    return ''
  }

  return text
}

/**
 * Extracts original player-authored chat content.
 * Unsigned LPC or server formatting is never used as a command source.
 *
 * @param {{ unsigned?: object, plainMessage?: unknown } | null} jsonMsg
 * @returns {string}
 */
export function extractPlayerChatContent (jsonMsg) {
  if (typeof jsonMsg?.plainMessage === 'string') {
    return jsonMsg.plainMessage.trim()
  }

  return readPlayerText(jsonMsg)
}
