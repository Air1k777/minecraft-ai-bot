import { normalizeUuid } from '../config.js'
import { authorizeSender } from '../security/authorization.js'
import { isAllowedCommand, isRateLimitExempt, ALLOWED_COMMANDS } from '../security/permissions.js'
import { parseCommand } from './parseCommand.js'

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
  return Object.values(bot.players ?? {}).find((player) => sameUuid(player.uuid, uuid)) ?? null
}

function formatHelp (prefix) {
  return `Commands: ${ALLOWED_COMMANDS.map((name) => `${prefix} ${name}`).join(', ')}`
}

/**
 * Handles one verified chat message through authorization, allowlisting, and actions.
 *
 * @param {{
 *   config: { ownerUuid: string, commandPrefix: string },
 *   logger: { warn: Function, info: Function, debug: Function },
 *   rateLimiter: { allow: Function },
 *   chat: { send: Function },
 *   actions: {
 *     getState: Function,
 *     getCurrentAction: Function,
 *     jump: Function,
 *     look: Function,
 *     follow: Function,
 *     stop: Function
 *   },
 *   bot: {
 *     username: string,
 *     uuid?: string,
 *     health?: number,
 *     food?: number,
 *     players: Record<string, { uuid: string, username: string, entity: object | null }>
 *   }
 * }} deps
 */
export function createCommandHandler (deps) {
  return async function handleIncomingChat (event) {
    const parsed = parseCommand(event.message, deps.config.commandPrefix)
    if (parsed.kind === 'ignore') {
      return { handled: false, reason: 'ignored' }
    }

    if (event.verified !== true) {
      deps.logger.warn(`Rejected command chat: ${event.verified === false ? 'unverified' : 'missing_verification'}`)
      return { handled: true, reason: event.verified === false ? 'unverified' : 'missing_verification' }
    }

    if (sameUuid(event.senderUuid, deps.bot.uuid)) {
      return { handled: false, reason: 'own_message' }
    }

    const authorization = authorizeSender(event.senderUuid, deps.config.ownerUuid)
    if (!authorization.allowed) {
      deps.logger.warn(`Rejected command chat: ${authorization.reason}`)
      return { handled: true, reason: authorization.reason }
    }

    if (parsed.kind === 'malformed') {
      deps.chat.send(`Malformed command. Use ${deps.config.commandPrefix} help`)
      return { handled: true, reason: parsed.reason }
    }

    if (!isAllowedCommand(parsed.name)) {
      deps.chat.send(`Unknown command. Use ${deps.config.commandPrefix} help`)
      return { handled: true, reason: 'unknown_command' }
    }

    if (!isRateLimitExempt(parsed.name) && !deps.rateLimiter.allow(deps.config.ownerUuid)) {
      deps.chat.send('Please wait before sending another command.')
      return { handled: true, reason: 'rate_limited' }
    }

    const owner = findPlayerByUuid(deps.bot, deps.config.ownerUuid)

    switch (parsed.name) {
      case 'help':
        deps.chat.send(formatHelp(deps.config.commandPrefix))
        break
      case 'status': {
        const health = Number.isFinite(deps.bot.health) ? deps.bot.health : 'unknown'
        const food = Number.isFinite(deps.bot.food) ? deps.bot.food : 'unknown'
        deps.chat.send(`Health ${health}, food ${food}, action ${deps.actions.getCurrentAction()}.`)
        break
      }
      case 'hello':
        deps.chat.send('Hello. I am ready.')
        break
      case 'jump':
        await deps.actions.jump()
        deps.chat.send('Jumping.')
        break
      case 'look':
        if (!owner) {
          deps.chat.send('I cannot see you right now.')
          break
        }
        await deps.actions.look(owner)
        break
      case 'follow':
        if (!owner) {
          deps.chat.send('I cannot see you right now.')
          break
        }
        deps.actions.follow(owner)
        break
      case 'stop':
        deps.actions.stop('owner_stop')
        deps.chat.send('Stopped.')
        break
      default:
        deps.chat.send(`Unknown command. Use ${deps.config.commandPrefix} help`)
        return { handled: true, reason: 'unknown_command' }
    }

    return { handled: true, reason: parsed.name }
  }
}
