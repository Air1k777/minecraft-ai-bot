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

function findUsernameByUuid (bot, uuid) {
  if (!uuid) {
    return null
  }

  const wanted = String(uuid).trim().toLowerCase().replace(/-/g, '')
  for (const player of Object.values(bot.players ?? {})) {
    const candidate = String(player?.uuid ?? '').trim().toLowerCase().replace(/-/g, '')
    if (candidate && candidate === wanted) {
      return player.username ?? null
    }
  }

  return null
}

/**
 * Registers connection lifecycle listeners once per bot instance.
 *
 * @param {{
 *   bot: import('mineflayer').Bot,
 *   logger: ReturnType<import('../logger.js').createLogger>,
 *   actions: ReturnType<import('../actions/manager.js').createActionManager>,
 *   onChat?: (event: { senderUuid: string | null, message: string }) => void,
 *   onInterrupt?: (reason: string, uuid?: string | null) => void,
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
    if (!options.identifyOnly) {
      logger.info(`Position: ${formatPosition(bot)}`)
    }
  })

  bot.on('respawn', () => {
    options.onInterrupt?.('respawn')
    actions.stop('dimension_or_respawn')
    actions.markSpawned()
    logger.info('Bot respawned')
    logger.info(`Position: ${formatPosition(bot)}`)
  })

  bot.on('death', () => {
    options.onInterrupt?.('death')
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
    options.onInterrupt?.('disconnect')
    actions.markDisconnected()
    logger.info(`Disconnected${reason ? `: ${sanitizeLogText(reason)}` : ''}`)
  })

  bot.on('playerLeft', (player) => {
    if (player?.uuid) {
      options.onInterrupt?.('player_left', player.uuid)
      actions.handleTargetLost(player.uuid)
    }
  })

  bot.on('entityGone', (entity) => {
    if (entity?.uuid) {
      actions.handleTargetLost(entity.uuid)
    }
  })

  bot.on('message', (jsonMsg, position, senderUuid) => {
    const inspection = inspectIncomingChat({
      jsonMsg,
      position,
      senderUuid
    })

    if (options.identifyOnly) {
      if (!inspection.accepted) {
        return
      }

      const username = findUsernameByUuid(bot, inspection.senderUuid)
      const chatLine = username
        ? `${sanitizeLogText(username, 32)}: ${inspection.message}`
        : inspection.message
      logger.chat(chatLine)
      logger.info(`Sender UUID: ${inspection.senderUuid ?? 'unavailable'}`)
      return
    }

    if (inspection.message) {
      logger.chat(inspection.message)
    }

    if (!inspection.accepted) {
      const looksLikeCommand = options.commandPrefix
        ? parseCommand(inspection.message, options.commandPrefix).kind !== 'ignore'
        : false
      if (looksLikeCommand) {
        logger.warn(`Rejected chat command: ${inspection.reason}`)
      }
      return
    }

    if (typeof options.onChat === 'function') {
      options.onChat({
        senderUuid: inspection.senderUuid,
        message: inspection.message
      })
    }
  })
}
