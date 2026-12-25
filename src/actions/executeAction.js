import { normalizeUuid } from '../config.js'
import { observeBlocks } from '../observations/blocks.js'
import { observeEquipment } from '../observations/equipment.js'
import { observeMobs, observePlayers } from '../observations/entities.js'
import {
  formatEquipment,
  formatFind,
  formatInventory,
  formatLocationPrivate,
  formatLocationPublic,
  formatMobs,
  formatPlayers,
  formatStatus,
  formatSurroundings
} from '../observations/format.js'
import { observeInventory } from '../observations/inventory.js'
import { observePlayerState } from '../observations/playerState.js'
import { observeSurroundings } from '../observations/surroundings.js'
import { dimensionYBounds, isValidWorldXZ, parseCoordinate } from '../navigation/coordinates.js'
import { ALLOWED_COMMANDS } from '../security/permissions.js'

function sameUuid (left, right) {
  if (!left || !right) {
    return false
  }
  try {
    return normalizeUuid(left) === normalizeUuid(right)
  } catch {
    return false
  }
}

function findPlayerByUuid (bot, uuid) {
  const fromPlayers = Object.values(bot.players ?? {}).find((player) => sameUuid(player.uuid, uuid))
  if (fromPlayers) {
    return fromPlayers
  }

  const entity = Object.values(bot.entities ?? {}).find((entry) => sameUuid(entry?.uuid, uuid))
  if (!entity) {
    return null
  }
  return { uuid: entity.uuid, username: entity.username ?? 'owner', entity }
}

function actionOutcome (ok, reason, accepted, completed) {
  return { ok, reason, accepted, completed }
}

function observationOptions (config) {
  return {
    observationRadius: config.observationRadius ?? 24,
    blockSearchRadius: config.blockSearchRadius ?? 16,
    maxSearchResults: config.maxSearchResults ?? 8,
    ownerUuid: config.ownerUuid
  }
}

function formatHelp (prefix, aiEnabled) {
  const commands = `Commands: ${ALLOWED_COMMANDS.join(', ')}`
  if (!aiEnabled) {
    return commands
  }
  return `${commands}. You can also talk to me after ${prefix}.`
}

/**
 * Executes one explicitly approved action. Direct commands and AI decisions
 * share this path. Model text never selects Mineflayer methods.
 *
 * @param {object} deps
 * @param {{ name: string, args?: string[], arguments?: object, aiEnabled?: boolean }} request
 */
export async function executeApprovedAction (deps, request) {
  const name = request.name
  const args = request.args ?? []
  const aiArgs = request.arguments ?? {}
  const owner = findPlayerByUuid(deps.bot, deps.config.ownerUuid)
  const observe = observationOptions(deps.config)

  switch (name) {
    case 'help':
      deps.chat.send(formatHelp(deps.config.commandPrefix, request.aiEnabled === true))
      return { ok: true, reason: 'help' }
    case 'hello':
      deps.chat.send('Hello. I am ready.')
      return { ok: true, reason: 'hello' }
    case 'status': {
      const result = observePlayerState(deps.bot, deps.actions)
      deps.chat.send(formatStatus(result))
      deps.logger.observation?.('Status inspected')
      return { ok: true, reason: 'status' }
    }
    case 'inventory': {
      const item = args[0] ?? aiArgs.item
      const result = observeInventory(deps.bot, item ? { item } : {})
      deps.chat.send(formatInventory(result))
      deps.logger.observation?.('Inventory inspected')
      return { ok: result.ok, reason: result.ok ? 'inventory' : result.reason }
    }
    case 'equipment': {
      const result = observeEquipment(deps.bot)
      deps.chat.send(formatEquipment(result))
      deps.logger.observation?.('Equipment inspected')
      return { ok: result.ok, reason: result.ok ? 'equipment' : result.reason }
    }
    case 'location': {
      const result = observePlayerState(deps.bot, deps.actions)
      deps.logger.info(formatLocationPrivate(result))
      deps.chat.send(formatLocationPublic(result))
      deps.logger.observation?.('Location inspected')
      return { ok: result.ok, reason: 'location' }
    }
    case 'players': {
      const result = observePlayers(deps.bot, {
        radius: observe.observationRadius,
        maxResults: observe.maxSearchResults,
        ownerUuid: observe.ownerUuid
      })
      deps.chat.send(formatPlayers(result))
      deps.logger.observation?.('Nearby player entities inspected')
      return { ok: result.ok, reason: result.ok ? 'players' : result.reason }
    }
    case 'mobs': {
      const result = observeMobs(deps.bot, {
        radius: observe.observationRadius,
        maxResults: observe.maxSearchResults,
        filter: aiArgs.filter
      })
      deps.chat.send(formatMobs(result))
      deps.logger.observation?.('Nearby mobs inspected')
      return { ok: result.ok, reason: result.ok ? 'mobs' : result.reason }
    }
    case 'find':
    case 'find_block': {
      const block = args[0] ?? aiArgs.block
      if (!block) {
        deps.chat.send('Tell me which block to look for.')
        return { ok: false, reason: 'missing_block' }
      }
      const result = observeBlocks(deps.bot, {
        block,
        radius: observe.blockSearchRadius,
        maxResults: observe.maxSearchResults
      })
      deps.chat.send(formatFind(result))
      if (result.ok && result.found) {
        deps.logger.observation?.(`Found ${result.count} nearby ${result.block}`)
      }
      return { ok: result.ok, reason: result.ok ? 'find' : result.reason }
    }
    case 'surroundings': {
      const result = observeSurroundings(deps.bot, observe)
      deps.chat.send(formatSurroundings(result))
      deps.logger.observation?.('Surroundings inspected')
      return { ok: result.ok, reason: result.ok ? 'surroundings' : result.reason }
    }
    case 'jump': {
      const accepted = await deps.actions.jump()
      if (accepted === false) {
        return actionOutcome(false, 'jump_unavailable', false, false)
      }
      deps.chat.send('Jumping.')
      return actionOutcome(true, 'jump', true, true)
    }
    case 'look': {
      if (!owner?.entity) {
        deps.chat.send('I cannot see you right now.')
        return actionOutcome(false, 'look_unavailable', false, false)
      }
      const accepted = await deps.actions.look(owner)
      if (accepted === false) {
        return actionOutcome(false, 'look_unavailable', false, false)
      }
      return actionOutcome(true, 'look', true, true)
    }
    case 'follow':
      if (!owner?.entity) {
        deps.chat.send('I cannot see you right now.')
        return actionOutcome(false, 'follow_unavailable', false, false)
      }
      if (deps.actions.follow(owner) === false) {
        return actionOutcome(false, 'follow_unavailable', false, false)
      }
      return actionOutcome(true, 'follow', true, false)
    case 'come':
      if (!owner?.entity) {
        deps.chat.send('I cannot see you right now.')
        return actionOutcome(false, 'come_unavailable', false, false)
      }
      if (deps.actions.come(owner) === false) {
        return actionOutcome(false, 'come_unavailable', false, false)
      }
      return actionOutcome(true, 'come', true, deps.actions.getState?.() !== 'navigating')
    case 'goto': {
      const x = parseCoordinate(args[0])
      const y = parseCoordinate(args[1])
      const z = parseCoordinate(args[2])
      if (x == null || y == null || z == null || !isValidWorldXZ(x) || !isValidWorldXZ(z)) {
        deps.chat.send('Use three valid integer coordinates.')
        return actionOutcome(false, 'invalid_coordinates', false, false)
      }
      const bounds = dimensionYBounds(deps.bot)
      if (y < bounds.minY || y > bounds.maxY) {
        deps.chat.send('That Y coordinate is outside this dimension.')
        return actionOutcome(false, 'invalid_coordinates', false, false)
      }
      if (deps.actions.goto({ x, y, z }) === false) {
        return actionOutcome(false, 'goto_rejected', false, false)
      }
      return actionOutcome(true, 'goto', true, deps.actions.getState?.() !== 'navigating')
    }
    case 'stop':
      deps.actions.stop(request.source === 'ai' ? 'ai_stop' : 'owner_stop')
      deps.chat.send(request.source === 'ai' ? 'I stopped moving.' : 'Stopped.')
      return actionOutcome(true, 'stop', true, true)
    default:
      deps.chat.send('I cannot do that yet.')
      return { ok: false, reason: 'unsupported_action' }
  }
}
