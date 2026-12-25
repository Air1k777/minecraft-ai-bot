import { extractPlayerChatContent } from './chatContent.js'

/**
 * Validates a Mineflayer message event before any command is considered.
 * Identity comes from the packet sender UUID. Unsigned formatting is ignored.
 *
 * @param {{
 *   jsonMsg?: object | null,
 *   position?: string | null,
 *   senderUuid?: string | null
 * }} event
 * @returns {{
 *   accepted: boolean,
 *   reason: string,
 *   senderUuid: string | null,
 *   message: string
 * }}
 */
export function inspectIncomingChat (event) {
  const senderUuid = event.senderUuid ?? null
  const message = extractPlayerChatContent(event.jsonMsg)

  if (event.position !== 'chat') {
    return {
      accepted: false,
      reason: 'system_or_non_chat',
      senderUuid,
      message
    }
  }

  if (!message) {
    return {
      accepted: false,
      reason: 'missing_player_content',
      senderUuid,
      message: ''
    }
  }

  return {
    accepted: true,
    reason: 'player_chat',
    senderUuid,
    message
  }
}
