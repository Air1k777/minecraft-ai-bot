import { loadAiConfig, ConfigError } from '../src/config.js'
import { createOllamaClient } from '../src/ai/ollamaClient.js'
import { interpretInstruction } from '../src/ai/interpretInstruction.js'

async function main () {
  let config
  try {
    config = loadAiConfig(process.env)
  } catch (error) {
    const message = error instanceof ConfigError ? error.message : 'Invalid AI configuration.'
    console.error(`[ERROR] ${message}`)
    process.exitCode = 1
    return
  }

  const client = createOllamaClient({
    baseUrl: config.aiBaseUrl,
    model: config.aiModel,
    thinking: config.aiThinking,
    temperature: config.aiTemperature,
    timeoutMs: config.aiTimeoutMs,
    maxOutputTokens: config.aiMaxOutputTokens
  })

  const startedAt = Date.now()
  try {
    const result = await interpretInstruction({
      instruction: 'Come with me',
      context: { health: 20, food: 18, currentAction: 'none' },
      client
    })
    const elapsedMs = Date.now() - startedAt

    if (!result.ok) {
      console.error(`[ERROR] Ollama returned an invalid decision: ${result.reason}`)
      process.exitCode = 1
      return
    }

    console.log(`[INFO] AI provider: ${config.aiProvider}`)
    console.log(`[INFO] AI model: ${config.aiModel}`)
    console.log(`[INFO] Selected action: ${result.decision.action}`)
    console.log(`[INFO] Reply: ${result.decision.reply}`)
    console.log(`[INFO] Response time: ${elapsedMs} ms`)
  } catch (error) {
    console.error(`[ERROR] ${error instanceof Error ? error.message : 'Ollama smoke test failed.'}`)
    process.exitCode = 1
  }
}

main()
