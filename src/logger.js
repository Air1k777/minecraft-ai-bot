const LEVELS = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3
}

const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g

/**
 * Removes control characters and limits length before untrusted text is logged.
 * @param {unknown} value
 * @param {number} [maxLength]
 * @returns {string}
 */
export function sanitizeLogText (value, maxLength = 200) {
  const text = String(value ?? '')
    .replace(CONTROL_CHARS, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (text.length <= maxLength) {
    return text
  }

  return `${text.slice(0, maxLength)}...`
}

/**
 * Creates a small console logger with level filtering.
 * @param {string} [level]
 */
export function createLogger (level = 'info') {
  const currentLevel = LEVELS[level] ?? LEVELS.info

  function write (levelName, prefix, message) {
    if ((LEVELS[levelName] ?? LEVELS.info) > currentLevel) {
      return
    }

    const line = `[${prefix}] ${sanitizeLogText(message, 500)}`
    if (levelName === 'error') {
      console.error(line)
      return
    }
    if (levelName === 'warn') {
      console.warn(line)
      return
    }
    console.log(line)
  }

  return {
    error (message) {
      write('error', 'ERROR', message)
    },
    warn (message) {
      write('warn', 'WARN', message)
    },
    info (message) {
      write('info', 'INFO', message)
    },
    debug (message) {
      write('debug', 'DEBUG', message)
    },
    chat (message) {
      write('info', 'CHAT', message)
    },
    action (message) {
      write('info', 'ACTION', message)
    },
    ai (message) {
      write('info', 'AI', message)
    },
    navigation (message) {
      write('info', 'NAVIGATION', message)
    },
    observation (message) {
      write('info', 'OBSERVATION', message)
    }
  }
}
