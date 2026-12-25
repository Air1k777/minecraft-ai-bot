export const AI_ACTIONS = Object.freeze([
  'follow',
  'stop',
  'jump',
  'look',
  'status',
  'none'
])

const AI_ACTION_SET = new Set(AI_ACTIONS)
const MAX_REPLY_LENGTH = 200

export const AI_RESPONSE_FORMAT = Object.freeze({
  type: 'object',
  properties: {
    action: {
      type: 'string',
      enum: [...AI_ACTIONS]
    },
    reply: {
      type: 'string'
    }
  },
  required: ['action', 'reply'],
  additionalProperties: false
})

/**
 * Validates one structured model decision independently of provider schema checks.
 *
 * @param {unknown} value
 * @returns {{ ok: true, decision: { action: string, reply: string } } | { ok: false, reason: string }}
 */
export function validateAiDecision (value) {
  if (value == null || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, reason: 'invalid_response' }
  }

  const keys = Object.keys(value)
  if (keys.length !== 2 || !keys.includes('action') || !keys.includes('reply')) {
    return { ok: false, reason: 'unexpected_properties' }
  }

  if (typeof value.action !== 'string' || typeof value.reply !== 'string') {
    return { ok: false, reason: 'invalid_types' }
  }

  if (!AI_ACTION_SET.has(value.action)) {
    return { ok: false, reason: 'unknown_action' }
  }

  const reply = value.reply.trim()
  if (!reply) {
    return { ok: false, reason: 'empty_reply' }
  }
  if (reply.length > MAX_REPLY_LENGTH) {
    return { ok: false, reason: 'reply_too_long' }
  }

  return {
    ok: true,
    decision: {
      action: value.action,
      reply
    }
  }
}

/**
 * Parses model content into a validated decision.
 * @param {unknown} content
 */
export function parseAiDecision (content) {
  if (content && typeof content === 'object') {
    return validateAiDecision(content)
  }

  if (typeof content !== 'string' || !content.trim()) {
    return { ok: false, reason: 'empty_response' }
  }

  try {
    return validateAiDecision(JSON.parse(content))
  } catch {
    return { ok: false, reason: 'malformed_json' }
  }
}
