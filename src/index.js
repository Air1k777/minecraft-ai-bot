import { loadConfig, ConfigError, normalizeUuid } from './config.js'
import { createLogger } from './logger.js'
import { createBot, describeConnectionError } from './minecraft/createBot.js'
import { registerBotEvents } from './minecraft/events.js'
import { createChatActions } from './actions/chat.js'
import { createActionManager } from './actions/manager.js'
import { createRateLimiter } from './security/rateLimit.js'
import { createCommandHandler } from './commands/handleCommand.js'
import { createOllamaClient } from './ai/ollamaClient.js'
import { createAiSession } from './ai/aiSession.js'
import { interpretInstruction } from './ai/interpretInstruction.js'

function start () {
  let config
  try {
    config = loadConfig(process.env, { requireOwner: true })
  } catch (error) {
    const message = error instanceof ConfigError ? error.message : 'Invalid configuration.'
    console.error(`[ERROR] ${message}`)
    process.exitCode = 1
    return
  }

  const logger = createLogger(config.logLevel)
  logger.info('Starting Minecraft bot')
  if (config.aiEnabled) {
    logger.info(`AI enabled: ${config.aiProvider} / ${config.aiModel}`)
  } else {
    logger.info('AI disabled')
  }

  const { bot, endpoint } = createBot(config)
  logger.info(`Connecting to ${endpoint.label}`)

  const chat = createChatActions({ bot, logger })
  const actions = createActionManager({ bot, logger, chat, config })
  const rateLimiter = createRateLimiter()
  const aiSession = createAiSession()
  const ollamaClient = config.aiEnabled
    ? createOllamaClient({
      baseUrl: config.aiBaseUrl,
      model: config.aiModel,
      thinking: config.aiThinking,
      temperature: config.aiTemperature,
      timeoutMs: config.aiTimeoutMs,
      maxOutputTokens: config.aiMaxOutputTokens
    })
    : null

  const handleIncomingChat = createCommandHandler({
    config,
    logger,
    rateLimiter,
    chat,
    actions,
    bot,
    aiSession,
    interpretInstruction: ollamaClient
      ? (request) => interpretInstruction({
        ...request,
        client: ollamaClient,
        logger
      })
      : undefined
  })

  registerBotEvents({
    bot,
    logger,
    actions,
    commandPrefix: config.commandPrefix,
    onInterrupt (reason, uuid) {
      if (reason === 'player_left') {
        try {
          if (!uuid || normalizeUuid(uuid) !== config.ownerUuid) {
            return
          }
        } catch {
          return
        }
      }
      handleIncomingChat.cancelPendingAi()
    },
    onChat (event) {
      handleIncomingChat(event).catch((error) => {
        logger.error(error instanceof Error ? error.message : 'Command handling failed')
      })
    }
  })

  bot.once('error', (error) => {
    logger.error(describeConnectionError(error, endpoint))
  })

  let shuttingDown = false
  function shutdown (signal) {
    if (shuttingDown) {
      return
    }
    shuttingDown = true
    logger.info(`Shutting down after ${signal}`)
    handleIncomingChat.cancelPendingAi()
    actions.stop('shutdown')
    actions.markDisconnected()
    try {
      bot.quit('Bot shutting down')
    } catch {
      bot.end()
    }
  }

  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
}

start()
