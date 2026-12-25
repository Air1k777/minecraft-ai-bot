import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createOllamaClient, OllamaError } from '../src/ai/ollamaClient.js'

function createClient (fetchImpl, timeoutMs = 50) {
  return createOllamaClient({
    baseUrl: 'http://127.0.0.1:11434',
    model: 'qwen3:4b',
    thinking: false,
    temperature: 0,
    timeoutMs,
    maxOutputTokens: 150,
    fetchImpl
  })
}

describe('Ollama client', () => {
  it('returns model content from a successful response', async () => {
    const client = createClient(async () => ({
      ok: true,
      arrayBuffer: async () => Buffer.from(JSON.stringify({
        message: { content: '{"action":"none","reply":"Hello."}' }
      }))
    }))

    const content = await client.chat({
      systemPrompt: 'System',
      instruction: 'Hello'
    })
    assert.equal(content, '{"action":"none","reply":"Hello."}')
  })

  it('rejects HTTP errors', async () => {
    const client = createClient(async () => ({
      ok: false,
      arrayBuffer: async () => Buffer.from('nope')
    }))

    await assert.rejects(
      () => client.chat({ systemPrompt: 'System', instruction: 'Hello' }),
      (error) => error instanceof OllamaError && error.reason === 'http_error'
    )
  })

  it('rejects network failures', async () => {
    const client = createClient(async () => {
      throw new Error('connect ECONNREFUSED')
    })

    await assert.rejects(
      () => client.chat({ systemPrompt: 'System', instruction: 'Hello' }),
      (error) => error instanceof OllamaError && error.reason === 'network_error'
    )
  })

  it('times out slow requests', async () => {
    const client = createClient((_url, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => {
        const error = new Error('aborted')
        error.name = 'AbortError'
        reject(error)
      })
    }), 20)

    await assert.rejects(
      () => client.chat({ systemPrompt: 'System', instruction: 'Hello' }),
      (error) => error instanceof OllamaError && error.reason === 'timeout'
    )
  })

  it('cancels an in-flight request', async () => {
    const client = createClient((_url, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => {
        const error = new Error('aborted')
        error.name = 'AbortError'
        reject(error)
      })
    }), 1000)

    const controller = new AbortController()
    const pending = client.chat({
      systemPrompt: 'System',
      instruction: 'Hello',
      signal: controller.signal
    })
    controller.abort()

    await assert.rejects(
      () => pending,
      (error) => error instanceof OllamaError && error.reason === 'timeout'
    )
  })
})
