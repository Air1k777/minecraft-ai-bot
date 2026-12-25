const HISTORY_LIMIT = 8
const MIN_TRAVERSAL_CELLS = 3
const WINDOW_DISPLACEMENT = 2
const RETRY_COOLDOWN_MS = 1000

function snapshot (position) {
  if (!position) {
    return null
  }
  const x = Number(position.x)
  const y = Number(position.y)
  const z = Number(position.z)
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
    return null
  }
  return { x, y, z }
}

function cellKey (position) {
  return `${Math.floor(position.x)},${Math.floor(position.y)},${Math.floor(position.z)}`
}

function horizontalDistance (left, right) {
  const dx = left.x - right.x
  const dz = left.z - right.z
  return Math.sqrt(dx * dx + dz * dz)
}

/**
 * Lightweight progress watchdog used only while navigation is active.
 *
 * @param {{
 *   now?: () => number,
 *   stuckTimeoutMs: number,
 *   maxRetries: number,
 *   historyLimit?: number,
 *   retryCooldownMs?: number
 * }} options
 */
export function createRecoveryWatchdog (options) {
  const now = options.now ?? (() => Date.now())
  const historyLimit = options.historyLimit ?? HISTORY_LIMIT
  const retryCooldownMs = options.retryCooldownMs ?? RETRY_COOLDOWN_MS
  let lastProgressAt = now()
  let history = []
  let retries = 0
  let lastRetryAt = 0

  function remember (position) {
    const point = snapshot(position)
    if (!point) {
      return
    }
    history.push(point)
    if (history.length > historyLimit) {
      history.shift()
    }
  }

  function uniqueCells () {
    return new Set(history.map(cellKey)).size
  }

  function madeProgress (moving) {
    if (history.length === 0) {
      return true
    }
    if (moving === false) {
      return false
    }

    // History survives one-block hops. A-B-A-B motion stays inside a 1-block
    // window, while detours, stairs, and ordinary travel leave that window.
    if (uniqueCells() >= MIN_TRAVERSAL_CELLS) {
      return true
    }
    return horizontalDistance(history[0], history[history.length - 1]) >= WINDOW_DISPLACEMENT
  }

  function noteProgress (position) {
    lastProgressAt = now()
    if (history.length === 0) {
      remember(position)
    }
  }

  function clearHistory (position) {
    history = []
    remember(position)
  }

  return {
    reset (position) {
      retries = 0
      lastRetryAt = 0
      lastProgressAt = now()
      clearHistory(position)
    },
    noteProgress,
    getRetries () {
      return retries
    },
    /**
     * @param {{ position?: object, waiting?: boolean, moving?: boolean }} state
     * @returns {'progress' | 'waiting' | 'stuck' | 'cooldown' | 'exhausted'}
     */
    check (state) {
      if (state.waiting) {
        lastProgressAt = now()
        clearHistory(state.position)
        return 'waiting'
      }

      remember(state.position)

      if (madeProgress(state.moving)) {
        noteProgress(state.position)
        return 'progress'
      }

      if (lastRetryAt && now() - lastRetryAt < retryCooldownMs) {
        return 'cooldown'
      }

      if (now() - lastProgressAt < options.stuckTimeoutMs) {
        return 'progress'
      }

      if (retries >= options.maxRetries) {
        return 'exhausted'
      }

      retries += 1
      lastRetryAt = now()
      lastProgressAt = now()
      clearHistory(state.position)
      return 'stuck'
    }
  }
}
