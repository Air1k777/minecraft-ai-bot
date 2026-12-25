const HISTORY_LIMIT = 8
const HORIZONTAL_PROGRESS = 1
const VERTICAL_PROGRESS = 0.9
const STAIR_HORIZONTAL_PROGRESS = 0.4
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

function horizontalDistance (left, right) {
  const dx = left.x - right.x
  const dz = left.z - right.z
  return Math.sqrt(dx * dx + dz * dz)
}

function cellKey (position) {
  return `${Math.floor(position.x)},${Math.floor(position.y)},${Math.floor(position.z)}`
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

  function madeProgress (position, moving) {
    const current = snapshot(position)
    if (!current || history.length === 0) {
      return true
    }
    if (moving === false) {
      return false
    }

    const origin = history[0]
    const horizontal = horizontalDistance(origin, current)
    const vertical = Math.abs(current.y - origin.y)
    if (horizontal >= HORIZONTAL_PROGRESS) {
      return true
    }
    if (vertical >= VERTICAL_PROGRESS && horizontal >= STAIR_HORIZONTAL_PROGRESS) {
      return true
    }
    return uniqueCells() >= 3 && horizontal >= 0.8
  }

  function noteProgress (position) {
    lastProgressAt = now()
    history = []
    remember(position)
  }

  return {
    reset (position) {
      retries = 0
      lastRetryAt = 0
      noteProgress(position)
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
        noteProgress(state.position)
        return 'waiting'
      }

      remember(state.position)

      if (madeProgress(state.position, state.moving)) {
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
      history = []
      remember(state.position)
      return 'stuck'
    }
  }
}
