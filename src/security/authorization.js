import { normalizeUuid } from '../config.js'

/**
 * Authorizes a chat sender by the server-provided player UUID.
 * Usernames and display names are never treated as proof of identity.
 *
 * @param {string | null | undefined} senderUuid
 * @param {string | null | undefined} ownerUuid
 * @returns {{ allowed: boolean, reason: string }}
 */
export function authorizeSender (senderUuid, ownerUuid) {
  if (!ownerUuid) {
    return { allowed: false, reason: 'owner_not_configured' }
  }

  if (!senderUuid) {
    return { allowed: false, reason: 'missing_sender_uuid' }
  }

  let normalizedSender
  try {
    normalizedSender = normalizeUuid(senderUuid)
  } catch {
    return { allowed: false, reason: 'invalid_sender_uuid' }
  }

  if (normalizedSender !== ownerUuid) {
    return { allowed: false, reason: 'unauthorized_uuid' }
  }

  return { allowed: true, reason: 'authorized' }
}
