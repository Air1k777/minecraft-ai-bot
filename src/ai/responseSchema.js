import { normalizeIdentifier } from '../observations/names.js'

export const AI_ACTIONS = Object.freeze([
  'follow',
  'come',
  'stop',
  'jump',
  'look',
  'status',
  'inventory',
  'equipment',
  'location',
  'players',
  'mobs',
  'find_block',
  'surroundings',
  'none'
])

const AI_ACTION_SET = new Set(AI_ACTIONS)
const MAX_REPLY_LENGTH = 200
const ARGUMENT_KEYS = Object.freeze(['item', 'block', 'filter'])
const ACTIONS_WITH_OPTIONAL_ARGS = Object.freeze({
  inventory: ['item'],
  mobs: ['filter'],
  find_block: ['block']
})

export const AI_RESPONSE_FORMAT = Object.freeze({
  type: 'object',
  properties: {
    action: {
      type: 'string',
      enum: [...AI_ACTIONS]
    },
    arguments: {
      type: 'object',
      properties: {
        item: { type: 'string' },
        block: { type: 'string' },
        filter: { type: 'string' }
      },
      additionalProperties: false
    },
    reply: {
      type: 'string'
    }
  },
  required: ['action', 'reply'],
  additionalProperties: false
})

function validateArguments (action, rawArguments) {
  if (rawArguments == null) {
    if (action === 'find_block') {
      return { ok: false, reason: 'missing_arguments' }
    }
    return { ok: true, arguments: {} }
  }

  if (typeof rawArguments !== 'object' || Array.isArray(rawArguments)) {
    return { ok: false, reason: 'invalid_arguments' }
  }

  const keys = Object.keys(rawArguments)
  if (keys.some((key) => !ARGUMENT_KEYS.includes(key))) {
    return { ok: false, reason: 'unknown_arguments' }
  }

  const allowed = ACTIONS_WITH_OPTIONAL_ARGS[action] ?? []
  if (keys.some((key) => !allowed.includes(key))) {
    return { ok: false, reason: 'unexpected_arguments' }
  }

  const validated = {}
  for (const key of keys) {
    const value = rawArguments[key]
    if (typeof value !== 'string') {
      return { ok: false, reason: 'invalid_argument_types' }
    }
    const identifier = normalizeIdentifier(value)
    if (!identifier) {
      return { ok: false, reason: 'invalid_identifier' }
    }
    validated[key] = identifier
  }

  if (action === 'find_block' && !validated.block) {
    return { ok: false, reason: 'missing_arguments' }
  }

  return { ok: true, arguments: validated }
}

/**
 * Validates one structured model decision independently of provider schema checks.
 *
 * @param {unknown} value
 * @returns {{ ok: true, decision: { action: string, reply: string, arguments: object } } | { ok: false, reason: string }}
 */
export function validateAiDecision (value) {
  if (value == null || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, reason: 'invalid_response' }
  }

  const keys = Object.keys(value)
  if (!keys.includes('action') || !keys.includes('reply') || keys.some((key) => !['action', 'reply', 'arguments'].includes(key))) {
    return { ok: false, reason: 'unexpected_properties' }
  }

  if (typeof value.action !== 'string' || typeof value.reply !== 'string') {
    return { ok: false, reason: 'invalid_types' }
  }

  if (!AI_ACTION_SET.has(value.action)) {
    return { ok: false, reason: 'unknown_action' }
  }

  const parsedArguments = validateArguments(value.action, value.arguments)
  if (!parsedArguments.ok) {
    return parsedArguments
  }

  const reply = value.reply.trim()
  if (value.action === 'none' && !reply) {
    return { ok: false, reason: 'empty_reply' }
  }
  if (reply.length > MAX_REPLY_LENGTH) {
    return { ok: false, reason: 'reply_too_long' }
  }

  return {
    ok: true,
    decision: {
      action: value.action,
      reply,
      arguments: parsedArguments.arguments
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
