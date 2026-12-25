import { extractPlayerChatContent, extractUnsignedChatContent } from './chatContent.js'

/**
 * Validates a Mineflayer message event before any command is considered.
 * UUID presence alone is never enough: the message must be player chat with
 * verified signed content.
 *
 * @param {{
 *   jsonMsg?: object | null,
 *   position?: string | null,
 *   senderUuid?: string | null,
 *   verified?: boolean | null
 * }} event
 * @returns {{
 *   accepted: boolean,
 *   reason: string,
 *   senderUuid: string | null,
 *   message: string,
 *   verified: boolean | null,
 *   diagnostic?: string
 * }}
 */
export function inspectIncomingChat (event) {
  const senderUuid = event.senderUuid ?? null
  const verified = event.verified ?? null
  const signedContent = extractPlayerChatContent(event.jsonMsg)
  const unsignedContent = extractUnsignedChatContent(event.jsonMsg)

  if (event.position !== 'chat') {
    return {
      accepted: false,
      reason: 'system_or_non_chat',
      senderUuid,
      message: signedContent,
      verified
    }
  }

  if (unsignedContent && unsignedContent !== signedContent) {
    return {
      accepted: false,
      reason: 'signed_unsigned_disagreement',
      senderUuid,
      message: signedContent,
      verified,
      diagnostic: 'Signed chat content disagrees with unsigned replacement content.'
    }
  }

  if (unsignedContent) {
    return {
      accepted: false,
      reason: 'unsigned_replacement_content',
      senderUuid,
      message: signedContent,
      verified,
      diagnostic: 'Unsigned replacement content is present and cannot authorize commands.'
    }
  }

  if (verified !== true) {
    return {
      accepted: false,
      reason: verified === false ? 'unverified' : 'missing_verification',
      senderUuid,
      message: signedContent,
      verified,
      diagnostic: 'Chat message verification is missing or failed. ViaProxy may not be preserving signed chat verification.'
    }
  }

  if (!signedContent) {
    return {
      accepted: false,
      reason: 'missing_signed_content',
      senderUuid,
      message: '',
      verified
    }
  }

  return {
    accepted: true,
    reason: 'verified_signed_chat',
    senderUuid,
    message: signedContent,
    verified: true
  }
}
