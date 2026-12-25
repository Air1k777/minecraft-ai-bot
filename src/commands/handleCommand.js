import { normalizeUuid } from '../config.js'
import { executeApprovedAction } from '../actions/executeAction.js'
import { authorizeSender } from '../security/authorization.js'
import { isAllowedCommand, isMovementCommand, isRateLimitExempt, isValidDirectArgs } from '../security/permissions.js'
import { assertSafeAiReply } from '../security/chatSafety.js'
import { extractPrefixedText, parseCommand } from './parseCommand.js'

const MAX_INSTRUCTION_LENGTH = 200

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
 * @param {object} deps
 */
export function createCommandHandler (deps) {
  const aiEnabled = deps.config.aiEnabled === true && typeof deps.interpretInstruction === 'function'
  const executeAction = deps.executeAction ?? executeApprovedAction

  function cancelPendingAi () {
    deps.aiSession?.cancel()
  }

  async function executeDirectCommand (parsed) {
    if (isMovementCommand(parsed.name)) {
      cancelPendingAi()
    }

    if (!isRateLimitExempt(parsed.name) && !deps.rateLimiter.allow(deps.config.ownerUuid)) {
      deps.chat.send('Please wait before sending another command.')
      return { handled: true, reason: 'rate_limited' }
    }

    const result = await executeAction(deps, {
      name: parsed.name,
      args: parsed.args,
      source: 'direct',
      aiEnabled
    })
    return { handled: true, reason: result.reason }
  }

  async function executeAiDecision (decision, token, senderUuid) {
    if (!deps.aiSession?.isCurrent(token)) {
      return { handled: true, reason: 'stale_ai_decision' }
    }

    const authorization = authorizeSender(senderUuid, deps.config.ownerUuid)
    if (!authorization.allowed || deps.actions.getState() === 'disconnected') {
      return { handled: true, reason: 'stale_ai_decision' }
    }

    if (decision.action === 'none') {
      try {
        deps.chat.send(assertSafeAiReply(decision.reply, deps.config.commandPrefix))
      } catch {
        deps.chat.send('I cannot say that safely.')
      }
      return { handled: true, reason: 'none' }
    }

    if (isMovementCommand(decision.action) || decision.action === 'come') {
      cancelPendingAi()
    }

    const result = await executeAction(deps, {
      name: decision.action,
      arguments: decision.arguments ?? {},
      source: 'ai',
      aiEnabled
    })
    return { handled: true, reason: result.reason }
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
    if (parsed.kind === 'command' && isAllowedCommand(parsed.name) && isValidDirectArgs(parsed.name, parsed.args)) {
      return executeDirectCommand(parsed)
    }

    if (!aiEnabled) {
      if (parsed.kind === 'malformed' || (parsed.kind === 'command' && isAllowedCommand(parsed.name))) {
        deps.chat.send(`Malformed command. Use ${deps.config.commandPrefix} help`)
        return { handled: true, reason: parsed.kind === 'malformed' ? parsed.reason : 'unexpected_arguments' }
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
