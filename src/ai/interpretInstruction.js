import { buildSystemPrompt } from './systemPrompt.js'
import { parseAiDecision } from './responseSchema.js'

/**
 * Interprets one authorized player instruction through the configured AI client.
 * This module never receives a Mineflayer bot instance.
 *
 * @param {{
 *   instruction: string,
 *   context: { health?: number | string, food?: number | string, currentAction?: string },
 *   client: { chat: Function },
 *   logger?: { ai?: Function, debug?: Function },
 *   signal?: AbortSignal
 * }} options
 */
export async function interpretInstruction (options) {
  const startedAt = Date.now()
  options.logger?.ai?.('Interpreting instruction')

  const content = await options.client.chat({
    systemPrompt: buildSystemPrompt(options.context),
    instruction: options.instruction,
    signal: options.signal
  })

  const parsed = parseAiDecision(content)
  const elapsedMs = Date.now() - startedAt
  options.logger?.debug?.(`AI request completed in ${elapsedMs} ms`)

  if (!parsed.ok) {
    return { ok: false, reason: parsed.reason, elapsedMs }
  }

  const argumentSummary = Object.keys(parsed.decision.arguments ?? {}).length > 0
    ? ` ${JSON.stringify(parsed.decision.arguments)}`
    : ''
  options.logger?.ai?.(`Selected action: ${parsed.decision.action}${argumentSummary}`)
  return { ok: true, decision: parsed.decision, elapsedMs }
}
