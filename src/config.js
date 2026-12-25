const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1'])
const AUTH_MODES = new Set(['offline', 'microsoft'])
const LOG_LEVELS = new Set(['error', 'warn', 'info', 'debug'])
const AI_PROVIDERS = new Set(['ollama'])
const UUID_PATTERN = /^[0-9a-f]{32}$/
const AI_MODEL_PATTERN = /^[A-Za-z0-9._:-]{1,80}$/

export class ConfigError extends Error {
  constructor (message) {
    super(message)
    this.name = 'ConfigError'
  }
}

/**
 * Normalizes a Minecraft UUID to lowercase dashed form.
 * @param {string} value
 * @returns {string}
 */
export function normalizeUuid (value) {
  const hex = String(value ?? '').trim().toLowerCase().replace(/-/g, '')
  if (!UUID_PATTERN.test(hex)) {
    throw new ConfigError('UUID values must contain 32 hexadecimal characters.')
  }

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function readString (env, name, fallback = '') {
  const value = env[name]
  if (value === undefined || value === null) {
    return fallback
  }
  return String(value).trim()
}

function readBoolean (env, name, fallback) {
  const raw = readString(env, name, '')
  if (raw === '') {
    return fallback
  }

  const normalized = raw.toLowerCase()
  if (normalized === 'true') return true
  if (normalized === 'false') return false
  throw new ConfigError(`${name} must be true or false.`)
}

function readPort (env, name, fallback) {
  const raw = readString(env, name, String(fallback))
  if (!/^\d+$/.test(raw)) {
    throw new ConfigError(`${name} must be an integer between 1 and 65535.`)
  }

  const port = Number(raw)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ConfigError(`${name} must be an integer between 1 and 65535.`)
  }

  return port
}

function requireNonEmpty (value, name) {
  if (!value) {
    throw new ConfigError(`${name} is required.`)
  }
  return value
}

function readInteger (env, name, fallback, min, max) {
  const raw = readString(env, name, String(fallback))
  if (!/^-?\d+$/.test(raw)) {
    throw new ConfigError(`${name} must be an integer between ${min} and ${max}.`)
  }

  const value = Number(raw)
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new ConfigError(`${name} must be an integer between ${min} and ${max}.`)
  }

  return value
}

function readNumber (env, name, fallback, min, max) {
  const raw = readString(env, name, String(fallback))
  const value = Number(raw)
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new ConfigError(`${name} must be a number between ${min} and ${max}.`)
  }
  return value
}

function validateAiBaseUrl (value) {
  let parsed
  try {
    parsed = new URL(value)
  } catch {
    throw new ConfigError('AI_BASE_URL must be a valid HTTP or HTTPS URL.')
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ConfigError('AI_BASE_URL must be a valid HTTP or HTTPS URL.')
  }
  if (parsed.username || parsed.password) {
    throw new ConfigError('AI_BASE_URL must not include credentials.')
  }
  if (!parsed.hostname) {
    throw new ConfigError('AI_BASE_URL must include a hostname.')
  }

  return parsed.origin
}

function validatePrefix (prefix) {
  if (!prefix.startsWith('!') || prefix.length < 2 || prefix.length > 16) {
    throw new ConfigError('COMMAND_PREFIX must start with ! and be 2 to 16 characters long.')
  }
  if (/\s/.test(prefix) || prefix.includes('/')) {
    throw new ConfigError('COMMAND_PREFIX must not contain spaces or slash characters.')
  }
  return prefix
}

/**
 * Loads and validates process configuration.
 * Secret values are never included in thrown error messages.
 *
 * @param {NodeJS.ProcessEnv} [env]
 * @param {{ requireOwner?: boolean }} [options]
 */
export function loadConfig (env = process.env, options = {}) {
  const requireOwner = options.requireOwner !== false
  const proxyEnabled = readBoolean(env, 'PROXY_ENABLED', true)
  const botAuth = readString(env, 'BOT_AUTH', proxyEnabled ? 'offline' : 'microsoft').toLowerCase()
  const logLevel = readString(env, 'LOG_LEVEL', 'info').toLowerCase()
  const ownerUuidRaw = readString(env, 'OWNER_UUID', '')

  if (!AUTH_MODES.has(botAuth)) {
    throw new ConfigError('BOT_AUTH must be offline or microsoft.')
  }
  if (!LOG_LEVELS.has(logLevel)) {
    throw new ConfigError('LOG_LEVEL must be error, warn, info, or debug.')
  }

  const config = {
    serverHost: requireNonEmpty(readString(env, 'MC_SERVER_HOST', '127.0.0.1'), 'MC_SERVER_HOST'),
    serverPort: readPort(env, 'MC_SERVER_PORT', 25565),
    clientVersion: requireNonEmpty(readString(env, 'MC_CLIENT_VERSION', '26.1'), 'MC_CLIENT_VERSION'),
    proxyEnabled,
    proxyHost: readString(env, 'PROXY_HOST', '127.0.0.1'),
    proxyPort: readPort(env, 'PROXY_PORT', 25568),
    botUsername: requireNonEmpty(readString(env, 'BOT_USERNAME', ''), 'BOT_USERNAME'),
    botAuth,
    ownerUuid: null,
    commandPrefix: validatePrefix(readString(env, 'COMMAND_PREFIX', '!bot')),
    logLevel,
    aiEnabled: readBoolean(env, 'AI_ENABLED', false),
    aiProvider: readString(env, 'AI_PROVIDER', 'ollama').toLowerCase(),
    aiBaseUrl: validateAiBaseUrl(readString(env, 'AI_BASE_URL', 'http://127.0.0.1:11434')),
    aiModel: readString(env, 'AI_MODEL', 'qwen3:4b'),
    aiThinking: readBoolean(env, 'AI_THINKING', false),
    aiTemperature: readNumber(env, 'AI_TEMPERATURE', 0, 0, 2),
    aiTimeoutMs: readInteger(env, 'AI_TIMEOUT_MS', 15000, 1000, 120000),
    aiMaxOutputTokens: readInteger(env, 'AI_MAX_OUTPUT_TOKENS', 200, 16, 512),
    observationRadius: readInteger(env, 'OBSERVATION_RADIUS', 24, 4, 48),
    blockSearchRadius: readInteger(env, 'BLOCK_SEARCH_RADIUS', 16, 4, 32),
    maxSearchResults: readInteger(env, 'MAX_SEARCH_RESULTS', 8, 1, 16),
    navigationMaxDistance: readInteger(env, 'NAVIGATION_MAX_DISTANCE', 64, 8, 128),
    navigationTimeoutMs: readInteger(env, 'NAVIGATION_TIMEOUT_MS', 60000, 5000, 180000),
    navigationStuckTimeoutMs: readInteger(env, 'NAVIGATION_STUCK_TIMEOUT_MS', 5000, 2000, 15000),
    navigationMaxRetries: readInteger(env, 'NAVIGATION_MAX_RETRIES', 3, 1, 5)
  }

  if (!AI_PROVIDERS.has(config.aiProvider)) {
    throw new ConfigError('AI_PROVIDER must be ollama.')
  }
  if (!AI_MODEL_PATTERN.test(config.aiModel)) {
    throw new ConfigError('AI_MODEL contains unsupported characters.')
  }

  if (config.clientVersion !== '26.1') {
    throw new ConfigError('MC_CLIENT_VERSION must be 26.1 until official Mineflayer support for a newer client is verified.')
  }

  if (proxyEnabled) {
    requireNonEmpty(config.proxyHost, 'PROXY_HOST')
    if (!LOOPBACK_HOSTS.has(config.proxyHost)) {
      throw new ConfigError('PROXY_HOST must be a loopback address while the local proxy accepts unauthenticated clients.')
    }
    if (botAuth !== 'offline') {
      throw new ConfigError('BOT_AUTH must be offline when PROXY_ENABLED is true so ViaProxy can own Microsoft authentication.')
    }
  } else if (botAuth !== 'microsoft') {
    throw new ConfigError('BOT_AUTH must be microsoft when PROXY_ENABLED is false and the Paper server uses online mode.')
  }

  if (requireOwner) {
    if (!ownerUuidRaw) {
      throw new ConfigError('OWNER_UUID is required. Identify the owner UUID first; the bot will not authorize the first player who speaks.')
    }
    config.ownerUuid = normalizeUuid(ownerUuidRaw)
  } else if (ownerUuidRaw) {
    config.ownerUuid = normalizeUuid(ownerUuidRaw)
  }

  return config
}

/**
 * Loads only the AI settings needed by the optional Ollama smoke test.
 * @param {NodeJS.ProcessEnv} [env]
 */
export function loadAiConfig (env = process.env) {
  const aiProvider = readString(env, 'AI_PROVIDER', 'ollama').toLowerCase()
  const aiModel = readString(env, 'AI_MODEL', 'qwen3:4b')

  if (!AI_PROVIDERS.has(aiProvider)) {
    throw new ConfigError('AI_PROVIDER must be ollama.')
  }
  if (!AI_MODEL_PATTERN.test(aiModel)) {
    throw new ConfigError('AI_MODEL contains unsupported characters.')
  }

  return {
    aiProvider,
    aiBaseUrl: validateAiBaseUrl(readString(env, 'AI_BASE_URL', 'http://127.0.0.1:11434')),
    aiModel,
    aiThinking: readBoolean(env, 'AI_THINKING', false),
    aiTemperature: readNumber(env, 'AI_TEMPERATURE', 0, 0, 2),
    aiTimeoutMs: readInteger(env, 'AI_TIMEOUT_MS', 15000, 1000, 120000),
    aiMaxOutputTokens: readInteger(env, 'AI_MAX_OUTPUT_TOKENS', 200, 16, 512)
  }
}

/**
 * Returns the host and port Mineflayer should connect to.
 * @param {ReturnType<typeof loadConfig>} config
 */
export function getConnectEndpoint (config) {
  if (config.proxyEnabled) {
    return {
      host: config.proxyHost,
      port: config.proxyPort,
      label: 'local proxy'
    }
  }

  return {
    host: config.serverHost,
    port: config.serverPort,
    label: 'Minecraft server'
  }
}
