function describeItem (item) {
  if (!item?.name) {
    return { name: null, durabilityRemaining: null, maxDurability: null }
  }

  const maxDurability = Number.isFinite(item.maxDurability) ? item.maxDurability : null
  const durabilityUsed = Number.isFinite(item.durabilityUsed) ? item.durabilityUsed : null
  const durabilityRemaining = maxDurability != null && durabilityUsed != null
    ? Math.max(0, maxDurability - durabilityUsed)
    : null

  return {
    name: item.name,
    durabilityRemaining,
    maxDurability
  }
}

/**
 * Reads equipped items from the player inventory slots.
 * @param {object} bot
 */
export function observeEquipment (bot) {
  const slots = bot?.inventory?.slots
  if (!Array.isArray(slots)) {
    return { ok: false, reason: 'equipment_unavailable' }
  }

  return {
    ok: true,
    mainHand: describeItem(bot.heldItem ?? slots[36 + (bot.quickBarSlot ?? 0)]),
    offhand: describeItem(slots[45]),
    helmet: describeItem(slots[5]),
    chestplate: describeItem(slots[6]),
    leggings: describeItem(slots[7]),
    boots: describeItem(slots[8])
  }
}
