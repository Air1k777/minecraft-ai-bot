export const ALLOWED_COMMANDS = Object.freeze([
  'help',
  'status',
  'hello',
  'inventory',
  'equipment',
  'location',
  'players',
  'mobs',
  'find',
  'surroundings',
  'jump',
  'look',
  'follow',
  'come',
  'goto',
  'stop'
])

const ALLOWED_COMMAND_SET = new Set(ALLOWED_COMMANDS)
const NO_ARG_COMMANDS = new Set([
  'help',
  'status',
  'hello',
  'equipment',
  'location',
  'players',
  'mobs',
  'surroundings',
  'jump',
  'look',
  'follow',
  'come',
  'stop'
])
const IDENTIFIER_PATTERN = /^[a-z0-9_]{1,64}$/
const COORDINATE_PATTERN = /^-?\d+$/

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

export function isMovementCommand (commandName) {
  return commandName === 'jump' ||
    commandName === 'look' ||
    commandName === 'follow' ||
    commandName === 'come' ||
    commandName === 'goto' ||
    commandName === 'stop'
}

/**
 * Direct commands must match an exact approved argument shape.
 * Extra words such as "come with me" are left for natural-language routing.
 *
 * @param {string} commandName
 * @param {string[]} args
 * @returns {boolean}
 */
export function isValidDirectArgs (commandName, args = []) {
  if (!isAllowedCommand(commandName)) {
    return false
  }
  if (NO_ARG_COMMANDS.has(commandName)) {
    return args.length === 0
  }
  if (commandName === 'inventory') {
    return args.length === 0 || (args.length === 1 && IDENTIFIER_PATTERN.test(args[0].toLowerCase()))
  }
  if (commandName === 'find') {
    return args.length === 1 && IDENTIFIER_PATTERN.test(args[0].toLowerCase())
  }
  if (commandName === 'goto') {
    return args.length === 3 && args.every((value) => COORDINATE_PATTERN.test(value))
  }
  return false
}
