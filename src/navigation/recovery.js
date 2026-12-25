/**
 * Lightweight progress watchdog used only while navigation is active.
 *
 * @param {{
 *   now?: () => number,
 *   stuckTimeoutMs: number,
 *   maxRetries: number,
 *   progressDistance?: number
 * }} options
 */
export function createRecoveryWatchdog (options) {
  const now = options.now ?? (() => Date.now())
  const progressDistance = options.progressDistance ?? 0.6
  let lastProgressAt = now()
  let lastPosition = null
  let retries = 0
  let lastRetryAt = 0

  function snapshot (position) {
    if (!position) {
      return null
    }
    return { x: position.x, y: position.y, z: position.z }
  }

  function movedEnough (position) {
    if (!lastPosition || !position) {
      return true
    }
    const dx = position.x - lastPosition.x
    const dy = position.y - lastPosition.y
    const dz = position.z - lastPosition.z
    return Math.sqrt(dx * dx + dy * dy + dz * dz) >= progressDistance
  }

  return {
    reset (position) {
      lastProgressAt = now()
      lastPosition = snapshot(position)
      retries = 0
      lastRetryAt = 0
    },
    noteProgress (position) {
      lastProgressAt = now()
      lastPosition = snapshot(position)
    },
    getRetries () {
      return retries
    },
    /**
     * @param {{ position?: object, waiting?: boolean, moving?: boolean }} state
     * @returns {'progress' | 'waiting' | 'stuck' | 'exhausted'}
     */
    check (state) {
      if (state.waiting) {
        this.noteProgress(state.position)
        return 'waiting'
      }

      if (movedEnough(state.position)) {
        this.noteProgress(state.position)
        return 'progress'
      }

      if (now() - lastProgressAt < options.stuckTimeoutMs) {
        return 'progress'
      }

      if (retries >= options.maxRetries) {
        return 'exhausted'
      }

      if (now() - lastRetryAt < 1000) {
        return 'stuck'
      }

      retries += 1
      lastRetryAt = now()
      lastProgressAt = now()
      lastPosition = snapshot(state.position)
      return 'stuck'
    }
  }
}
