/**
 * Creates a simple per-sender sliding window rate limiter.
 * @param {{ windowMs?: number, max?: number, now?: () => number }} [options]
 */
export function createRateLimiter (options = {}) {
  const windowMs = options.windowMs ?? 4000
  const max = options.max ?? 4
  const now = options.now ?? (() => Date.now())
  const hits = new Map()

  function prune (senderKey, timestamp) {
    const recent = (hits.get(senderKey) ?? []).filter((time) => timestamp - time < windowMs)
    hits.set(senderKey, recent)
    return recent
  }

  return {
    /**
     * @param {string} senderKey
     * @returns {boolean} true when the request is allowed
     */
    allow (senderKey) {
      const timestamp = now()
      const recent = prune(senderKey, timestamp)
      if (recent.length >= max) {
        return false
      }
      recent.push(timestamp)
      hits.set(senderKey, recent)
      return true
    },
    reset () {
      hits.clear()
    }
  }
}
