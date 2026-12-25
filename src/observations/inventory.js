import { namesForCategory, resolveFilter } from './categories.js'

const INVENTORY_SLOT_START = 9
const INVENTORY_SLOT_END = 45
const INVENTORY_SLOT_COUNT = 36

function readSlotItem (slot) {
  if (!slot || !slot.name || !Number.isFinite(slot.count) || slot.count <= 0) {
    return null
  }
  return {
    name: slot.name,
    count: slot.count
  }
}

/**
 * Reads the bot inventory without exposing Mineflayer item objects.
 *
 * @param {object} bot
 * @param {{ item?: string }} [options]
 */
export function observeInventory (bot, options = {}) {
  const slots = bot?.inventory?.slots
  if (!Array.isArray(slots)) {
    return { ok: false, reason: 'inventory_unavailable' }
  }

  const totals = new Map()
  let usedSlots = 0

  for (let index = INVENTORY_SLOT_START; index < INVENTORY_SLOT_END; index += 1) {
    const item = readSlotItem(slots[index])
    if (!item) {
      continue
    }
    usedSlots += 1
    totals.set(item.name, (totals.get(item.name) ?? 0) + item.count)
  }

  let items = [...totals.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name))

  const filter = options.item ? resolveFilter(options.item) : null
  if (options.item && !filter) {
    return { ok: false, reason: 'invalid_item' }
  }

  if (filter?.kind === 'identifier') {
    if (!bot.registry?.itemsByName?.[filter.name]) {
      return { ok: false, reason: 'unknown_item' }
    }
    items = items.filter((item) => item.name === filter.name)
  } else if (filter?.kind === 'category') {
    const allowed = new Set(namesForCategory(bot.registry, filter.name, 'item'))
    items = items.filter((item) => allowed.has(item.name))
  }

  return {
    ok: true,
    items,
    usedSlots,
    totalSlots: INVENTORY_SLOT_COUNT,
    availableSlots: INVENTORY_SLOT_COUNT - usedSlots,
    filter: filter?.name ?? null
  }
}
