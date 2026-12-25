const MESSAGE_EXPIRE_MS = 420000n

function hasValue (value) {
  if (value == null) {
    return false
  }
  if (typeof value === 'string') {
    return value.length > 0
  }
  if (typeof value === 'object' && typeof value.length === 'number') {
    return value.length > 0
  }
  return true
}

function toBigInt (value) {
  if (typeof value === 'bigint') {
    return value
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return BigInt(Math.trunc(value))
  }
  if (typeof value === 'string' && /^-?\d+$/.test(value)) {
    return BigInt(value)
  }

  // minecraft-protocol/protodef stores i64 timestamps as a two-part array
  // with valueOf() returning a bigint. Live packets use that form.
  if (value && typeof value === 'object') {
    if (typeof value.valueOf === 'function') {
      const converted = value.valueOf()
      if (typeof converted === 'bigint') {
        return converted
      }
      if (typeof converted === 'number' && Number.isFinite(converted)) {
        return BigInt(Math.trunc(converted))
      }
    }

    if (Array.isArray(value) && value.length === 2) {
      const high = Number(value[0])
      const low = Number(value[1])
      if (Number.isInteger(high) && Number.isInteger(low)) {
        return BigInt.asIntN(64, (BigInt(high) << 32n) | BigInt.asUintN(32, BigInt(low)))
      }
    }
  }

  return null
}

function protocolFailureReasons (summary) {
  const reasons = []
  if (!summary.signaturePresent) {
    reasons.push('missing signature')
  }
  if (summary.unsignedReplacementPresent) {
    reasons.push('unsigned replacement content')
  }
  if (!summary.chainIntegrityAvailable) {
    reasons.push('missing chat session')
  } else if (!summary.chainIntegrityValid) {
    reasons.push('invalid chat chain')
  }
  if (!summary.timestampValid) {
    reasons.push(`timestamp ${summary.timestampStatus}`)
  }
  return reasons
}

function normalizeUuidKey (value) {
  return String(value ?? '').trim().toLowerCase()
}

/**
 * Finds a stored chat session without exposing keys or signatures.
 * @param {Record<string, object> | undefined} clientPlayers
 * @param {string | null | undefined} senderUuid
 */
export function lookupChatSession (clientPlayers, senderUuid) {
  if (!clientPlayers || !senderUuid) {
    return { session: null, matchedExactKey: false }
  }

  if (clientPlayers[senderUuid]) {
    return { session: clientPlayers[senderUuid], matchedExactKey: true }
  }

  const wanted = normalizeUuidKey(senderUuid)
  for (const [key, session] of Object.entries(clientPlayers)) {
    if (normalizeUuidKey(key) === wanted) {
      return { session, matchedExactKey: false }
    }
  }

  return { session: null, matchedExactKey: false }
}

function timestampStatus (timestamp, nowMs) {
  if (timestamp == null) {
    return 'missing'
  }

  const delta = nowMs - timestamp
  if (delta < 0n) {
    return 'future'
  }
  if (delta > MESSAGE_EXPIRE_MS) {
    return 'expired'
  }
  return 'valid'
}

/**
 * Builds a secret-safe summary of one incoming player_chat packet.
 * Raw signatures, keys, salts, and packet bodies are never included.
 *
 * @param {object} packet
 * @param {{
 *   clientPlayers?: Record<string, { sessionUuid?: unknown, publicKey?: unknown, hasChainIntegrity?: boolean }>,
 *   protocolVersion?: number | string | null,
 *   minecraftVersion?: string | null,
 *   nowMs?: number
 * }} [context]
 */
export function summarizePlayerChatPacket (packet, context = {}) {
  const senderUuid = packet?.senderUuid ?? packet?.sender ?? null
  const lookup = lookupChatSession(context.clientPlayers, senderUuid)
  const session = lookup.session
  const timestamp = toBigInt(packet?.timestamp)
  const nowMs = BigInt(context.nowMs ?? Date.now())
  const status = timestampStatus(timestamp, nowMs)

  const summary = {
    packetType: 'player_chat',
    protocolVersion: context.protocolVersion ?? null,
    minecraftVersion: context.minecraftVersion ?? null,
    signaturePresent: hasValue(packet?.signature),
    unsignedReplacementPresent: Boolean(packet?.unsignedChatContent),
    senderUuidPresent: Boolean(senderUuid),
    chatSessionPresent: Boolean(session?.sessionUuid),
    publicKeyPresent: Boolean(session?.publicKey),
    sessionLookupMatched: Boolean(session),
    timestampPresent: timestamp != null,
    timestampStatus: status,
    timestampValid: status === 'valid',
    chainIntegrityAvailable: Boolean(session),
    chainIntegrityValid: session ? session.hasChainIntegrity === true : false,
    failureReasons: []
  }
  summary.failureReasons = protocolFailureReasons(summary)
  return summary
}

/**
 * Formats a diagnostic summary as safe log lines.
 * @param {ReturnType<typeof summarizePlayerChatPacket>} summary
 * @returns {string[]}
 */
export function formatChatDiagnosticLines (summary) {
  return [
    `Chat diagnostic packet: ${summary.packetType}`,
    `Chat diagnostic protocol: ${summary.minecraftVersion ?? 'unknown'} (${summary.protocolVersion ?? 'unknown'})`,
    `Chat diagnostic signature present: ${summary.signaturePresent}`,
    `Chat diagnostic unsigned replacement present: ${summary.unsignedReplacementPresent}`,
    `Chat diagnostic sender UUID present: ${summary.senderUuidPresent}`,
    `Chat diagnostic chat session present: ${summary.chatSessionPresent}`,
    `Chat diagnostic public key present: ${summary.publicKeyPresent}`,
    `Chat diagnostic session lookup matched: ${summary.sessionLookupMatched}`,
    `Chat diagnostic timestamp present: ${summary.timestampPresent}`,
    `Chat diagnostic timestamp status: ${summary.timestampStatus}`,
    `Chat diagnostic timestamp valid: ${summary.timestampValid}`,
    `Chat diagnostic chain integrity available: ${summary.chainIntegrityAvailable}`,
    `Chat diagnostic chain integrity valid before verify: ${summary.chainIntegrityValid}`,
    `Chat diagnostic verification blocked by: ${summary.failureReasons.length > 0 ? summary.failureReasons.join(', ') : 'none detected before signature check'}`
  ]
}

function protocolIds (bot) {
  return {
    protocolVersion: bot.protocolVersion ?? bot._client?.protocolVersion ?? null,
    minecraftVersion: bot.version ?? bot._client?.version ?? null
  }
}

function logLines (logger, lines) {
  for (const line of lines) {
    logger.info(line)
  }
}

/**
 * Attaches temporary identify-mode listeners for chat verification diagnosis.
 * This must not be used by the gameplay bot.
 *
 * @param {import('mineflayer').Bot} bot
 * @param {{ info: Function }} logger
 */
export function attachIdentifyChatDiagnostics (bot, logger) {
  const client = bot._client
  if (!client || typeof client.on !== 'function') {
    logger.info('Chat diagnostic client is unavailable')
    return
  }

  logger.info('Identify mode chat verification diagnostics are enabled')
  logger.info('Chat diagnostic logs omit signatures, keys, tokens, and packet bodies')

  const onPlayerInfo = (packet) => {
    const initializeChat = packet?.action?.initialize_chat === true
    for (const entry of packet.data ?? []) {
      if (!initializeChat && !entry.chatSession) {
        continue
      }

      logger.info(`Chat diagnostic player_info initialize_chat: ${initializeChat}`)
      logger.info(`Chat diagnostic session update UUID present: ${Boolean(entry.uuid)}`)
      logger.info(`Chat diagnostic session advertised: ${Boolean(entry.chatSession)}`)
      logger.info(`Chat diagnostic session public key advertised: ${Boolean(entry.chatSession?.publicKey)}`)
    }
  }

  const onPlayerChat = (packet) => {
    const ids = protocolIds(bot)
    const summary = summarizePlayerChatPacket(packet, {
      clientPlayers: client._players,
      protocolVersion: ids.protocolVersion,
      minecraftVersion: ids.minecraftVersion
    })
    logLines(logger, formatChatDiagnosticLines(summary))
  }

  if (typeof client.prependListener === 'function') {
    client.prependListener('player_info', onPlayerInfo)
    client.prependListener('player_chat', onPlayerChat)
  } else {
    client.on('player_info', onPlayerInfo)
    client.on('player_chat', onPlayerChat)
  }

  client.on('playerChat', (data) => {
    const ids = protocolIds(bot)
    const lookup = lookupChatSession(client._players, data?.sender)
    logger.info('Chat diagnostic packet: playerChat')
    logger.info(`Chat diagnostic protocol: ${ids.minecraftVersion ?? 'unknown'} (${ids.protocolVersion ?? 'unknown'})`)
    logger.info(`Chat diagnostic unsigned replacement present: ${Boolean(data?.unsignedContent)}`)
    logger.info(`Chat diagnostic sender UUID present: ${Boolean(data?.sender)}`)
    logger.info(`Chat diagnostic chain integrity valid after verify: ${lookup.session ? lookup.session.hasChainIntegrity === true : false}`)
    logger.info(`Chat diagnostic protocol verification result: ${data?.verified === true ? 'verified' : data?.verified === false ? 'unverified' : 'missing'}`)
  })

  client.on('profileless_chat', () => {
    const ids = protocolIds(bot)
    logger.info('Chat diagnostic packet: profileless_chat')
    logger.info(`Chat diagnostic protocol: ${ids.minecraftVersion ?? 'unknown'} (${ids.protocolVersion ?? 'unknown'})`)
    logger.info('Chat diagnostic signature present: false')
    logger.info('Chat diagnostic sender UUID present: false')
    logger.info('Chat diagnostic protocol verification result: unverified')
  })

  bot.on('playerJoined', (player) => {
    logger.info(`Chat diagnostic joined player UUID present: ${Boolean(player?.uuid)}`)
    logger.info(`Chat diagnostic joined player chat session present: ${Boolean(player?.chatSession)}`)
    logger.info(`Chat diagnostic joined player public key present: ${Boolean(player?.chatSession?.publicKey || player?.profileKeys)}`)
  })

  bot.on('message', (_jsonMsg, position, senderUuid, verified) => {
    if (position !== 'chat') {
      return
    }

    logger.info(`Chat diagnostic Mineflayer sender UUID present: ${Boolean(senderUuid)}`)
    logger.info(`Chat diagnostic Mineflayer verified flag: ${verified === true ? 'verified' : verified === false ? 'unverified' : 'missing'}`)
  })
}
