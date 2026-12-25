import { loadConfig, ConfigError } from './config.js'
import { createLogger } from './logger.js'
import { createBot, describeConnectionError } from './minecraft/createBot.js'
import { registerBotEvents } from './minecraft/events.js'
import { createChatActions } from './actions/chat.js'
import { createActionManager } from './actions/manager.js'
import { createRateLimiter } from './security/rateLimit.js'
import { createCommandHandler } from './commands/handleCommand.js'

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

  const { bot, endpoint } = createBot(config)
  logger.info(`Connecting to ${endpoint.label}`)

  const chat = createChatActions({ bot, logger })
  const actions = createActionManager({ bot, logger, chat })
  const rateLimiter = createRateLimiter()
  const handleIncomingChat = createCommandHandler({
    config,
    logger,
    rateLimiter,
    chat,
    actions,
    bot
  })

  registerBotEvents({
    bot,
    logger,
    actions,
    commandPrefix: config.commandPrefix,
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
