import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import mineflayer from 'mineflayer'
import pathfinderPkg from 'mineflayer-pathfinder'
import { loadConfig, ConfigError } from '../src/config.js'

const projectRoot = fileURLToPath(new URL('..', import.meta.url))

async function collectJsFiles (directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []

  for (const entry of entries) {
    const fullPath = join(directory, entry.name)
    if (entry.isDirectory()) {
      files.push(...await collectJsFiles(fullPath))
      continue
    }
    if (entry.name.endsWith('.js')) {
      files.push(fullPath)
    }
  }

  return files
}

function checkSyntax (filePath) {
  const result = spawnSync(process.execPath, ['--check', filePath], { encoding: 'utf8' })
  if (result.status !== 0) {
    throw new Error(result.stderr || `Syntax check failed for ${filePath}`)
  }
}

async function main () {
  const files = []
  for (const folder of ['src', 'tests', 'scripts']) {
    files.push(...await collectJsFiles(join(projectRoot, folder)))
  }

  for (const file of files) {
    checkSyntax(file)
  }

  if (mineflayer.latestSupportedVersion !== '26.1') {
    throw new Error(`Unexpected Mineflayer latest version: ${mineflayer.latestSupportedVersion}`)
  }
  if (!pathfinderPkg.pathfinder || !pathfinderPkg.Movements || !pathfinderPkg.goals) {
    throw new Error('mineflayer-pathfinder did not export the expected API.')
  }

  try {
    loadConfig({}, { requireOwner: true })
    throw new Error('Expected empty configuration to fail.')
  } catch (error) {
    if (!(error instanceof ConfigError)) {
      throw error
    }
  }

  console.log(`[INFO] Syntax check passed for ${files.length} files`)
  console.log(`[INFO] Mineflayer latest supported version: ${mineflayer.latestSupportedVersion}`)
  console.log('[INFO] Pathfinder loaded successfully')
}

main().catch((error) => {
  console.error(`[ERROR] ${error.message}`)
  process.exitCode = 1
})
