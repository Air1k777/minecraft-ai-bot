/**
 * Reads text from a ChatMessage-like object without using unsigned replacement
 * content or decorated display names.
 *
 * @param {{ translate?: string, with?: Array<{ toString?: Function }>, text?: unknown, toString?: Function } | null} jsonMsg
 * @returns {string}
 */
function readSignedText (jsonMsg) {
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
 * Extracts player-authored signed chat content.
 * Unsigned replacement content is ignored.
 *
 * @param {{ unsigned?: object } | null} jsonMsg
 * @returns {string}
 */
export function extractPlayerChatContent (jsonMsg) {
  return readSignedText(jsonMsg)
}

/**
 * Extracts server-supplied unsigned replacement content when present.
 *
 * @param {{ unsigned?: object } | null} jsonMsg
 * @returns {string}
 */
export function extractUnsignedChatContent (jsonMsg) {
  if (!jsonMsg?.unsigned) {
    return ''
  }

  return readSignedText(jsonMsg.unsigned)
}
