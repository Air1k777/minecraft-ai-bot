/**
 * Allows one in-flight AI request and invalidates stale decisions after cancel.
 */
export function createAiSession () {
  let generation = 0
  let busy = false
  let abortController = null
  let busyNotified = false

  return {
    isBusy () {
      return busy
    },
    shouldNotifyBusy () {
      if (busyNotified) {
        return false
      }
      busyNotified = true
      return true
    },
    cancel () {
      generation += 1
      busy = false
      busyNotified = false
      if (abortController) {
        abortController.abort()
        abortController = null
      }
    },
    isCurrent (token) {
      return token === generation
    },
    /**
     * @template T
     * @param {(signal: AbortSignal, token: number) => Promise<T>} work
     */
    async run (work) {
      if (busy) {
        return { busy: true }
      }

      busy = true
      busyNotified = false
      const token = generation
      abortController = new AbortController()

      try {
        const value = await work(abortController.signal, token)
        if (token !== generation) {
          return { stale: true }
        }
        return { ok: true, value }
      } catch (error) {
        if (token !== generation) {
          return { cancelled: true }
        }
        throw error
      } finally {
        if (token === generation) {
          busy = false
          abortController = null
        }
      }
    }
  }
}
