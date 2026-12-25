const IDENTIFIER_PATTERN = /^[a-z0-9_]{1,64}$/

/**
 * Accepts canonical Minecraft registry identifiers only.
 * @param {unknown} value
 * @returns {string | null}
 */
export function normalizeIdentifier (value) {
  if (typeof value !== 'string') {
    return null
  }

  const name = value.trim().toLowerCase()
  if (!IDENTIFIER_PATTERN.test(name)) {
    return null
  }
  return name
}

/**
 * Converts a registry identifier into a short public label.
 * Custom item or entity names are never used.
 *
 * @param {string} name
 * @param {number} [count]
 * @returns {string}
 */
export function formatRegistryName (name, count = 1) {
  const label = String(name ?? 'unknown').replace(/_/g, ' ')
  if (count === 1) {
    return label
  }
  if (label.endsWith('s')) {
    return label
  }
  return `${label}s`
}

export function roundDistance (distance) {
  if (!Number.isFinite(distance)) {
    return null
  }
  return Math.max(0, Math.round(distance))
}

export function distanceBetween (left, right) {
  if (!left || !right) {
    return null
  }
  const dx = Number(left.x) - Number(right.x)
  const dy = Number(left.y) - Number(right.y)
  const dz = Number(left.z) - Number(right.z)
  const distance = Math.sqrt(dx * dx + dy * dy + dz * dz)
  return Number.isFinite(distance) ? distance : null
}
