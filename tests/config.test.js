import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { loadConfig, ConfigError, getConnectEndpoint, normalizeUuid } from '../src/config.js'

const validEnv = {
  MC_SERVER_HOST: '127.0.0.1',
  MC_SERVER_PORT: '25565',
  MC_CLIENT_VERSION: '26.1',
  PROXY_ENABLED: 'true',
  PROXY_HOST: '127.0.0.1',
  PROXY_PORT: '25568',
  BOT_USERNAME: 'BotAccount',
  BOT_AUTH: 'offline',
  OWNER_UUID: '123e4567-e89b-12d3-a456-426614174000',
  COMMAND_PREFIX: '!bot',
  LOG_LEVEL: 'info'
}

describe('configuration validation', () => {
  it('loads a valid proxy configuration', () => {
    const config = loadConfig(validEnv)
    assert.equal(config.botUsername, 'BotAccount')
    assert.equal(config.ownerUuid, '123e4567-e89b-12d3-a456-426614174000')
    assert.deepEqual(getConnectEndpoint(config), {
      host: '127.0.0.1',
      port: 25568,
      label: 'local proxy'
    })
  })

  it('normalizes undashed owner UUIDs', () => {
    const config = loadConfig({
      ...validEnv,
      OWNER_UUID: '123E4567E89B12D3A456426614174000'
    })
    assert.equal(config.ownerUuid, normalizeUuid('123e4567-e89b-12d3-a456-426614174000'))
  })

  it('rejects a missing owner UUID', () => {
    assert.throws(
      () => loadConfig({ ...validEnv, OWNER_UUID: '' }),
      (error) => error instanceof ConfigError && /OWNER_UUID/.test(error.message)
    )
  })

  it('rejects a non-loopback proxy host', () => {
    assert.throws(
      () => loadConfig({ ...validEnv, PROXY_HOST: '0.0.0.0' }),
      (error) => error instanceof ConfigError && /loopback/.test(error.message)
    )
  })

  it('rejects microsoft auth while the proxy is enabled', () => {
    assert.throws(
      () => loadConfig({ ...validEnv, BOT_AUTH: 'microsoft' }),
      (error) => error instanceof ConfigError && /offline/.test(error.message)
    )
  })

  it('rejects invalid ports', () => {
    assert.throws(
      () => loadConfig({ ...validEnv, PROXY_PORT: '70000' }),
      (error) => error instanceof ConfigError && /PROXY_PORT/.test(error.message)
    )
  })

  it('does not require OWNER_UUID in identification mode', () => {
    const config = loadConfig({ ...validEnv, OWNER_UUID: '' }, { requireOwner: false })
    assert.equal(config.ownerUuid, null)
  })

  it('loads default AI settings without enabling AI', () => {
    const config = loadConfig(validEnv)
    assert.equal(config.aiEnabled, false)
    assert.equal(config.aiProvider, 'ollama')
    assert.equal(config.aiBaseUrl, 'http://127.0.0.1:11434')
    assert.equal(config.aiModel, 'qwen3:4b')
    assert.equal(config.observationRadius, 24)
    assert.equal(config.navigationMaxDistance, 64)
  })

  it('rejects an oversized observation radius', () => {
    assert.throws(
      () => loadConfig({ ...validEnv, OBSERVATION_RADIUS: '200' }),
      (error) => error instanceof ConfigError && /OBSERVATION_RADIUS/.test(error.message)
    )
  })

  it('rejects a non-HTTP AI endpoint', () => {
    assert.throws(
      () => loadConfig({ ...validEnv, AI_BASE_URL: 'file:///tmp/ollama' }),
      (error) => error instanceof ConfigError && /AI_BASE_URL/.test(error.message)
    )
  })

  it('does not include secret values in error messages', () => {
    try {
      loadConfig({ ...validEnv, OWNER_UUID: 'not-a-uuid-secret-value' })
      assert.fail('expected validation to fail')
    } catch (error) {
      assert.equal(error instanceof ConfigError, true)
      assert.equal(error.message.includes('not-a-uuid-secret-value'), false)
    }
  })
})
