import { loadConfig, ConfigError } from './config.js'
import { createLogger } from './logger.js'
import { createBot, describeConnectionError } from './minecraft/createBot.js'
import { registerBotEvents, logKnownPlayerUuids } from './minecraft/events.js'
import { attachIdentifyChatDiagnostics } from './minecraft/chatDiagnostics.js'
import { createActionManager } from './actions/manager.js'

function startIdentify () {
  let config
  try {
    config = loadConfig(process.env, { requireOwner: false })
  } catch (error) {
    const message = error instanceof ConfigError ? error.message : 'Invalid configuration.'
    console.error(`[ERROR] ${message}`)
    process.exitCode = 1
    return
  }

  const logger = createLogger(config.logLevel)
  logger.info('Starting UUID identification mode')
  logger.info('Commands are disabled. No player will be authorized automatically.')

  const { bot, endpoint } = createBot(config)
  logger.info(`Connecting to ${endpoint.label}`)
  attachIdentifyChatDiagnostics(bot, logger)

  const chat = { send () { return false } }
  const actions = createActionManager({ bot, logger, chat })

  registerBotEvents({
    bot,
    logger,
    actions,
    identifyOnly: true
  })

  bot.once('spawn', () => {
    logKnownPlayerUuids(bot, logger)
  })

  bot.on('playerJoined', (player) => {
    logger.info(`Player joined ${player.username} UUID ${player.uuid ?? 'unavailable'}`)
  })

  bot.once('error', (error) => {
    logger.error(describeConnectionError(error, endpoint))
  })

  function shutdown (signal) {
    logger.info(`Shutting down after ${signal}`)
    actions.markDisconnected()
    try {
      bot.quit('Identify mode shutting down')
    } catch {
      bot.end()
    }
  }

  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
}

startIdentify()
