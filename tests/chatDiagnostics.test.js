import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import {
  attachIdentifyChatDiagnostics,
  formatChatDiagnosticLines,
  lookupChatSession,
  summarizePlayerChatPacket
} from '../src/minecraft/chatDiagnostics.js'

const senderUuid = '70c9fec6-3761-4d23-b499-0517ff8a29f8'

describe('chat verification diagnostics', () => {
  it('reports missing signature and session without exposing secrets', () => {
    const summary = summarizePlayerChatPacket({
      senderUuid,
      signature: null,
      unsignedChatContent: null,
      timestamp: BigInt(Date.now()),
      plainMessage: 'Hello bot',
      salt: 123n
    }, {
      clientPlayers: {},
      protocolVersion: 775,
      minecraftVersion: '26.1',
      nowMs: Date.now()
    })

    assert.equal(summary.signaturePresent, false)
    assert.equal(summary.unsignedReplacementPresent, false)
    assert.equal(summary.senderUuidPresent, true)
    assert.equal(summary.chatSessionPresent, false)
    assert.equal(summary.publicKeyPresent, false)
    assert.equal(summary.timestampValid, true)
    assert.equal(summary.chainIntegrityAvailable, false)
    assert.equal(JSON.stringify(summary).includes('Hello bot'), false)
    assert.equal(JSON.stringify(summary).includes('123'), false)
  })

  it('detects unsigned replacement content and an available session', () => {
    const summary = summarizePlayerChatPacket({
      senderUuid,
      signature: Buffer.alloc(256, 7),
      unsignedChatContent: { text: 'filtered' },
      timestamp: BigInt(Date.now())
    }, {
      clientPlayers: {
        [senderUuid]: {
          sessionUuid: 'session-present',
          publicKey: { type: 'public' },
          hasChainIntegrity: true
        }
      },
      nowMs: Date.now()
    })

    assert.equal(summary.signaturePresent, true)
    assert.equal(summary.unsignedReplacementPresent, true)
    assert.equal(summary.chatSessionPresent, true)
    assert.equal(summary.publicKeyPresent, true)
    assert.equal(summary.chainIntegrityValid, true)
    assert.equal(summary.failureReasons.includes('unsigned replacement content'), true)
    assert.equal(JSON.stringify(summary).includes('070707'), false)
    assert.equal(JSON.stringify(summary).includes('filtered'), false)
  })

  it('reads protodef i64 timestamp pairs used by live packets', () => {
    const nowMs = Date.now()
    const timestamp = [Math.floor(nowMs / 2 ** 32), nowMs >>> 0]
    timestamp.valueOf = () => BigInt(nowMs)

    const summary = summarizePlayerChatPacket({
      senderUuid,
      signature: Buffer.alloc(8, 1),
      timestamp
    }, { nowMs })

    assert.equal(summary.timestampPresent, true)
    assert.equal(summary.timestampValid, true)
    assert.equal(summary.timestampStatus, 'valid')
  })

  it('marks expired and future timestamps as invalid', () => {
    const nowMs = Date.now()
    const expired = summarizePlayerChatPacket({
      senderUuid,
      signature: Buffer.alloc(8, 1),
      timestamp: BigInt(nowMs - 500000)
    }, { nowMs })
    const future = summarizePlayerChatPacket({
      senderUuid,
      signature: Buffer.alloc(8, 1),
      timestamp: BigInt(nowMs + 5000)
    }, { nowMs })

    assert.equal(expired.timestampStatus, 'expired')
    assert.equal(expired.timestampValid, false)
    assert.equal(future.timestampStatus, 'future')
    assert.equal(future.timestampValid, false)
  })

  it('matches a stored session even if UUID casing differs', () => {
    const lookup = lookupChatSession({
      [senderUuid.toUpperCase()]: { sessionUuid: 'present', publicKey: {}, hasChainIntegrity: true }
    }, senderUuid)

    assert.equal(Boolean(lookup.session), true)
    assert.equal(lookup.matchedExactKey, false)
  })

  it('formats diagnostic lines without packet contents', () => {
    const lines = formatChatDiagnosticLines({
      packetType: 'player_chat',
      protocolVersion: 775,
      minecraftVersion: '26.1',
      signaturePresent: true,
      unsignedReplacementPresent: false,
      senderUuidPresent: true,
      chatSessionPresent: false,
      publicKeyPresent: false,
      sessionLookupMatched: false,
      timestampPresent: true,
      timestampStatus: 'valid',
      timestampValid: true,
      chainIntegrityAvailable: false,
      chainIntegrityValid: false,
      failureReasons: ['missing chat session']
    })

    assert.equal(lines.some((line) => line.includes('signature present: true')), true)
    assert.equal(lines.some((line) => line.includes('timestamp valid: true')), true)
    assert.equal(lines.join('\n').includes('Hello bot'), false)
  })

  it('logs identify diagnostics without signatures or message text', () => {
    const client = new EventEmitter()
    client._players = {}
    const bot = new EventEmitter()
    bot._client = client
    bot.version = '26.1'
    bot.protocolVersion = 775
    const lines = []

    attachIdentifyChatDiagnostics(bot, {
      info (message) {
        lines.push(message)
      }
    })

    client.emit('player_info', {
      action: { initialize_chat: true },
      data: [{
        uuid: senderUuid,
        chatSession: {
          uuid: 'session-id',
          publicKey: { keyBytes: Buffer.from('secret-key-bytes') }
        }
      }]
    })
    client.emit('player_chat', {
      senderUuid,
      signature: Buffer.from('secret-signature'),
      unsignedChatContent: null,
      timestamp: BigInt(Date.now()),
      plainMessage: 'Hello bot',
      salt: 99n
    })
    client.emit('playerChat', {
      sender: senderUuid,
      unsignedContent: null,
      verified: false
    })
    bot.emit('message', { toString: () => 'Hello bot' }, 'chat', senderUuid, false)

    const output = lines.join('\n')
    assert.equal(output.includes('Chat diagnostic signature present: true'), true)
    assert.equal(output.includes('Chat diagnostic protocol verification result: unverified'), true)
    assert.equal(output.includes('secret-signature'), false)
    assert.equal(output.includes('secret-key-bytes'), false)
    assert.equal(output.includes('Hello bot'), false)
  })
})
