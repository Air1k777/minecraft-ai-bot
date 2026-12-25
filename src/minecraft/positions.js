import { Vec3 } from 'vec3'

/**
 * True when a value is a Vec3-compatible position with Mineflayer helpers.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isVec3 (value) {
  return Boolean(value) && typeof value.floored === 'function' && typeof value.offset === 'function'
}

/**
 * Converts a coordinate-like value into a Vec3 instance.
 * Existing Vec3 objects are reused.
 *
 * @param {{ x?: number, y?: number, z?: number } | null | undefined} position
 * @returns {Vec3 | null}
 */
export function asVec3 (position) {
  if (isVec3(position)) {
    return position
  }
  if (!position) {
    return null
  }

  const x = Number(position.x)
  const y = Number(position.y)
  const z = Number(position.z)
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
    return null
  }
  return new Vec3(x, y, z)
}

/**
 * Builds a Vec3 for an integer or numeric block coordinate.
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {Vec3}
 */
export function blockPosition (x, y, z) {
  return new Vec3(x, y, z)
}
