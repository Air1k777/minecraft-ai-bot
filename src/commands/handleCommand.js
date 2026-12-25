import { normalizeUuid } from '../config.js'
import { authorizeSender } from '../security/authorization.js'
import { isAllowedCommand, isRateLimitExempt, ALLOWED_COMMANDS } from '../security/permissions.js'
import { assertSafeAiReply } from '../security/chatSafety.js'
import { extractPrefixedText, parseCommand } from './parseCommand.js'

const MAX_INSTRUCTION_LENGTH = 200
const MOVEMENT_COMMANDS = new Set(['jump', 'look', 'follow', 'stop'])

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

function formatHelp (prefix, aiEnabled) {
  const commands = `Commands: ${ALLOWED_COMMANDS.map((name) => `${prefix} ${name}`).join(', ')}`
  if (!aiEnabled) {
    return commands
  }
  return `${commands}. You can also talk to me after ${prefix}.`
}

function formatStatus (bot, actions) {
  const health = Number.isFinite(bot.health) ? bot.health : 'unknown'
  const food = Number.isFinite(bot.food) ? bot.food : 'unknown'
  return `Health ${health}, food ${food}, action ${actions.getCurrentAction()}.`
}

function isSafeInstruction (instruction) {
  if (!instruction || instruction.length > MAX_INSTRUCTION_LENGTH) {
    return false
  }
  if (/[\r\n]/.test(instruction) || instruction.startsWith('/')) {
    return false
  }
  return true
}

/**
 * Handles one player chat message through authorization, allowlisting, and actions.
 *
 * @param {{
 *   config: { ownerUuid: string, commandPrefix: string, aiEnabled?: boolean },
 *   logger: { warn: Function, info: Function, debug: Function, ai?: Function },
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
 *   },
 *   aiSession?: { cancel: Function, run: Function, isBusy: Function, shouldNotifyBusy: Function, isCurrent: Function },
 *   interpretInstruction?: Function
 * }} deps
 */
export function createCommandHandler (deps) {
  const aiEnabled = deps.config.aiEnabled === true && typeof deps.interpretInstruction === 'function'

  function cancelPendingAi () {
    deps.aiSession?.cancel()
  }

  async function executeDirectCommand (parsed) {
    if (MOVEMENT_COMMANDS.has(parsed.name)) {
      cancelPendingAi()
    }

    if (!isRateLimitExempt(parsed.name) && !deps.rateLimiter.allow(deps.config.ownerUuid)) {
      deps.chat.send('Please wait before sending another command.')
      return { handled: true, reason: 'rate_limited' }
    }

    const owner = findPlayerByUuid(deps.bot, deps.config.ownerUuid)

    switch (parsed.name) {
      case 'help':
        deps.chat.send(formatHelp(deps.config.commandPrefix, aiEnabled))
        break
      case 'status':
        deps.chat.send(formatStatus(deps.bot, deps.actions))
        break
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

  async function executeAiDecision (decision, token, senderUuid) {
    if (!deps.aiSession?.isCurrent(token)) {
      return { handled: true, reason: 'stale_ai_decision' }
    }

    const authorization = authorizeSender(senderUuid, deps.config.ownerUuid)
    if (!authorization.allowed || deps.actions.getState() === 'disconnected') {
      return { handled: true, reason: 'stale_ai_decision' }
    }

    const owner = findPlayerByUuid(deps.bot, deps.config.ownerUuid)

    switch (decision.action) {
      case 'follow':
        if (!owner?.entity) {
          deps.chat.send('I cannot see you right now.')
          return { handled: true, reason: 'follow_unavailable' }
        }
        deps.actions.follow(owner)
        return { handled: true, reason: 'follow' }
      case 'stop':
        deps.actions.stop('ai_stop')
        deps.chat.send('I stopped moving.')
        return { handled: true, reason: 'stop' }
      case 'jump':
        await deps.actions.jump()
        deps.chat.send('Jumping.')
        return { handled: true, reason: 'jump' }
      case 'look':
        if (!owner?.entity) {
          deps.chat.send('I cannot see you right now.')
          return { handled: true, reason: 'look_unavailable' }
        }
        await deps.actions.look(owner)
        return { handled: true, reason: 'look' }
      case 'status':
        deps.chat.send(formatStatus(deps.bot, deps.actions))
        return { handled: true, reason: 'status' }
      case 'none':
        try {
          deps.chat.send(assertSafeAiReply(decision.reply, deps.config.commandPrefix))
        } catch {
          deps.chat.send('I cannot say that safely.')
        }
        return { handled: true, reason: 'none' }
      default:
        deps.chat.send('I cannot do that yet.')
        return { handled: true, reason: 'unsupported_action' }
    }
  }

  async function handleNaturalLanguage (instruction, senderUuid) {
    if (!isSafeInstruction(instruction)) {
      deps.chat.send(`I cannot use that instruction. Use ${deps.config.commandPrefix} help`)
      return { handled: true, reason: 'invalid_instruction' }
    }

    if (!deps.rateLimiter.allow(deps.config.ownerUuid)) {
      deps.chat.send('Please wait before sending another command.')
      return { handled: true, reason: 'rate_limited' }
    }

    if (deps.aiSession.isBusy()) {
      if (deps.aiSession.shouldNotifyBusy()) {
        deps.chat.send('I am still working on the previous request.')
      }
      return { handled: true, reason: 'ai_busy' }
    }

    const result = await deps.aiSession.run(async (signal, token) => {
      const interpretation = await deps.interpretInstruction({
        instruction,
        context: {
          health: Number.isFinite(deps.bot.health) ? deps.bot.health : 'unknown',
          food: Number.isFinite(deps.bot.food) ? deps.bot.food : 'unknown',
          currentAction: deps.actions.getCurrentAction()
        },
        signal
      })
      return { interpretation, token }
    })

    if (result.busy) {
      return { handled: true, reason: 'ai_busy' }
    }
    if (result.stale || result.cancelled) {
      return { handled: true, reason: 'stale_ai_decision' }
    }

    const { interpretation, token } = result.value
    if (!interpretation.ok) {
      deps.chat.send('I cannot do that yet.')
      return { handled: true, reason: interpretation.reason }
    }

    return executeAiDecision(interpretation.decision, token, senderUuid)
  }

  async function handleIncomingChat (event) {
    const prefixedText = extractPrefixedText(event.message, deps.config.commandPrefix)
    if (prefixedText == null) {
      return { handled: false, reason: 'ignored' }
    }

    if (sameUuid(event.senderUuid, deps.bot.uuid)) {
      return { handled: false, reason: 'own_message' }
    }

    const authorization = authorizeSender(event.senderUuid, deps.config.ownerUuid)
    if (!authorization.allowed) {
      deps.logger.warn(`Rejected command chat: ${authorization.reason}`)
      return { handled: true, reason: authorization.reason }
    }

    if (!prefixedText) {
      deps.chat.send(`Malformed command. Use ${deps.config.commandPrefix} help`)
      return { handled: true, reason: 'missing_command' }
    }

    const parsed = parseCommand(event.message, deps.config.commandPrefix)
    if (parsed.kind === 'command' && isAllowedCommand(parsed.name)) {
      return executeDirectCommand(parsed)
    }

    if (!aiEnabled) {
      if (parsed.kind === 'malformed') {
        deps.chat.send(`Malformed command. Use ${deps.config.commandPrefix} help`)
        return { handled: true, reason: parsed.reason }
      }
      deps.chat.send(`Unknown command. Use ${deps.config.commandPrefix} help`)
      return { handled: true, reason: 'unknown_command' }
    }

    try {
      return await handleNaturalLanguage(prefixedText, event.senderUuid)
    } catch {
      deps.chat.send('I am having trouble thinking right now.')
      return { handled: true, reason: 'ai_unavailable' }
    }
  }

  handleIncomingChat.cancelPendingAi = cancelPendingAi
  return handleIncomingChat
}
