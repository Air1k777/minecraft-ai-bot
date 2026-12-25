import { AI_RESPONSE_FORMAT } from './responseSchema.js'

const MAX_RESPONSE_BYTES = 16384

export class OllamaError extends Error {
  constructor (message, reason) {
    super(message)
    this.name = 'OllamaError'
    this.reason = reason
  }
}

function chatUrl (baseUrl) {
  return new URL('/api/chat', baseUrl).href
}

async function readLimitedBody (response) {
  const buffer = Buffer.from(await response.arrayBuffer())
  if (buffer.length > MAX_RESPONSE_BYTES) {
    throw new OllamaError('Ollama response exceeded the size limit.', 'response_too_large')
  }
  return buffer.toString('utf8')
}

/**
 * Calls Ollama POST /api/chat. The endpoint comes only from configuration.
 *
 * @param {{
 *   baseUrl: string,
 *   model: string,
 *   thinking: boolean,
 *   temperature: number,
 *   timeoutMs: number,
 *   maxOutputTokens: number,
 *   fetchImpl?: typeof fetch
 * }} options
 */
export function createOllamaClient (options) {
  const fetchImpl = options.fetchImpl ?? fetch

  return {
    /**
     * @param {{ systemPrompt: string, instruction: string, signal?: AbortSignal }} request
     */
    async chat (request) {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), options.timeoutMs)
      const onAbort = () => controller.abort()
      request.signal?.addEventListener('abort', onAbort, { once: true })

      try {
        const response = await fetchImpl(chatUrl(options.baseUrl), {
          method: 'POST',
          redirect: 'error',
          headers: { 'content-type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            model: options.model,
            stream: false,
            think: options.thinking,
            format: AI_RESPONSE_FORMAT,
            options: {
              temperature: options.temperature,
              num_predict: options.maxOutputTokens
            },
            messages: [
              { role: 'system', content: request.systemPrompt },
              { role: 'user', content: request.instruction }
            ]
          })
        })

        if (!response.ok) {
          throw new OllamaError('Ollama returned an HTTP error.', 'http_error')
        }

        const raw = await readLimitedBody(response)
        if (!raw.trim()) {
          throw new OllamaError('Ollama returned an empty response.', 'empty_response')
        }

        let payload
        try {
          payload = JSON.parse(raw)
        } catch {
          throw new OllamaError('Ollama returned invalid JSON.', 'invalid_json')
        }

        const content = payload?.message?.content
        if (content == null || content === '') {
          throw new OllamaError('Ollama returned an empty model message.', 'empty_response')
        }

        return content
      } catch (error) {
        if (error instanceof OllamaError) {
          throw error
        }
        if (error?.name === 'AbortError') {
          throw new OllamaError('Ollama request was cancelled or timed out.', 'timeout')
        }
        throw new OllamaError('Ollama is unavailable.', 'network_error')
      } finally {
        clearTimeout(timeout)
        request.signal?.removeEventListener('abort', onAbort)
      }
    }
  }
}
