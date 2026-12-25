import mineflayer from 'mineflayer'
import pathfinderPkg from 'mineflayer-pathfinder'
import { getConnectEndpoint } from '../config.js'

const { pathfinder } = pathfinderPkg

/**
 * Creates a Mineflayer bot for the configured endpoint.
 * Pathfinder is loaded immediately so later spawn handling can configure movement.
 *
 * @param {ReturnType<import('../config.js').loadConfig>} config
 */
export function createBot (config) {
  const endpoint = getConnectEndpoint(config)
  const bot = mineflayer.createBot({
    host: endpoint.host,
    port: endpoint.port,
    username: config.botUsername,
    auth: config.botAuth,
    version: config.clientVersion,
    hideErrors: true,
    logErrors: false
  })

  bot.loadPlugin(pathfinder)
  return { bot, endpoint }
}

/**
 * Converts a connection failure into an actionable operator message.
 *
 * @param {unknown} error
 * @param {{ host: string, port: number, label: string }} endpoint
 * @returns {string}
 */
export function describeConnectionError (error, endpoint) {
  const code = error && typeof error === 'object' ? error.code : undefined
  if (code === 'ECONNREFUSED') {
    return `Connection refused at ${endpoint.host}:${endpoint.port}. Start the ${endpoint.label} and try again.`
  }
  if (code === 'ETIMEDOUT' || code === 'EHOSTUNREACH') {
    return `Could not reach ${endpoint.label} at ${endpoint.host}:${endpoint.port}.`
  }

  const message = error instanceof Error ? error.message : String(error)
  return `Connection error: ${message}`
}
