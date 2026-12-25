import { sanitizeLogText } from '../logger.js'
import { inspectIncomingChat } from './chatIntake.js'
import { parseCommand } from '../commands/parseCommand.js'

function formatKickReason (reason) {
  if (reason == null) {
    return 'unknown'
  }
  if (typeof reason === 'string') {
    return sanitizeLogText(reason)
  }
  try {
    return sanitizeLogText(JSON.stringify(reason))
  } catch {
    return 'unreadable kick reason'
  }
}

function formatPosition (bot) {
  const position = bot.entity?.position
  if (!position) {
    return 'unknown'
  }
  return `x=${position.x.toFixed(1)} y=${position.y.toFixed(1)} z=${position.z.toFixed(1)}`
}

/**
 * Registers connection lifecycle listeners once per bot instance.
 *
 * @param {{
 *   bot: import('mineflayer').Bot,
 *   logger: ReturnType<import('../logger.js').createLogger>,
 *   actions: ReturnType<import('../actions/manager.js').createActionManager>,
 *   onChat?: (event: { senderUuid: string | null, message: string, verified: boolean }) => void,
 *   commandPrefix?: string,
 *   identifyOnly?: boolean
 * }} options
 */
export function registerBotEvents (options) {
  const { bot, logger, actions } = options

  bot.once('login', () => {
    logger.info('Authentication completed')
  })

  bot.on('spawn', () => {
    actions.markSpawned()
    logger.info('Bot spawned')
    logger.info(`Position: ${formatPosition(bot)}`)
  })

  bot.on('respawn', () => {
    actions.stop('respawn')
    actions.markSpawned()
    logger.info('Bot respawned')
    logger.info(`Position: ${formatPosition(bot)}`)
  })

  bot.on('death', () => {
    actions.stop('death')
    logger.warn('Bot died')
  })

  bot.on('kicked', (reason) => {
    logger.error(`Kicked: ${formatKickReason(reason)}`)
  })

  bot.on('error', (error) => {
    logger.error(error instanceof Error ? error.message : String(error))
  })

  bot.on('end', (reason) => {
    actions.markDisconnected()
    logger.info(`Disconnected${reason ? `: ${sanitizeLogText(reason)}` : ''}`)
  })

  bot.on('playerLeft', (player) => {
    if (player?.uuid) {
      actions.handleTargetLost(player.uuid)
    }
  })

  bot.on('entityGone', (entity) => {
    if (entity?.uuid) {
      actions.handleTargetLost(entity.uuid)
    }
  })

  bot.on('message', (jsonMsg, position, senderUuid, verified) => {
    const inspection = inspectIncomingChat({
      jsonMsg,
      position,
      senderUuid,
      verified
    })

    if (inspection.message) {
      logger.chat(inspection.message)
    }

    if (options.identifyOnly) {
      if (position === 'chat') {
        logger.info(`Observed sender UUID: ${senderUuid ?? 'unavailable'}`)
        logger.info(`Observed chat verification: ${verified === true ? 'verified' : verified === false ? 'unverified' : 'missing'}`)
      }
      return
    }

    if (!inspection.accepted) {
      const looksLikeCommand = options.commandPrefix
        ? parseCommand(inspection.message, options.commandPrefix).kind !== 'ignore'
        : false
      if (looksLikeCommand || inspection.reason === 'signed_unsigned_disagreement' || inspection.reason === 'unsigned_replacement_content') {
        logger.warn(`Rejected chat command: ${inspection.reason}`)
        if (inspection.diagnostic) {
          logger.warn(inspection.diagnostic)
        }
      }
      return
    }

    if (typeof options.onChat === 'function') {
      options.onChat({
        senderUuid: inspection.senderUuid,
        message: inspection.message,
        verified: true
      })
    }
  })
}

/**
 * Logs currently known player UUIDs without authorizing anyone.
 * @param {import('mineflayer').Bot} bot
 * @param {ReturnType<import('../logger.js').createLogger>} logger
 */
export function logKnownPlayerUuids (bot, logger) {
  const players = Object.values(bot.players ?? {})
  if (players.length === 0) {
    logger.info('No players are currently listed.')
    return
  }

  for (const player of players) {
    logger.info(`Player ${sanitizeLogText(player.username, 32)} UUID ${player.uuid ?? 'unavailable'}`)
  }
}
