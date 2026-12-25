export const ALLOWED_COMMANDS = Object.freeze([
  'help',
  'status',
  'hello',
  'jump',
  'look',
  'follow',
  'stop'
])

const ALLOWED_COMMAND_SET = new Set(ALLOWED_COMMANDS)

/**
 * Default-deny command allowlist.
 * @param {string} commandName
 * @returns {boolean}
 */
export function isAllowedCommand (commandName) {
  return ALLOWED_COMMAND_SET.has(commandName)
}

/**
 * Emergency stop is never blocked by ordinary command rate limits.
 * @param {string} commandName
 * @returns {boolean}
 */
export function isRateLimitExempt (commandName) {
  return commandName === 'stop'
}
