import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import mineflayer from 'mineflayer'
import pathfinderPkg from 'mineflayer-pathfinder'
import minecraftData from 'minecraft-data'

describe('installed dependencies', () => {
  it('loads Mineflayer and reports 26.1 as the latest supported client', () => {
    assert.equal(mineflayer.latestSupportedVersion, '26.1')
    assert.equal(mineflayer.testedVersions.includes('26.1'), true)
    assert.equal(mineflayer.testedVersions.includes('26.2'), false)
  })

  it('loads Pathfinder exports', () => {
    assert.equal(typeof pathfinderPkg.pathfinder, 'function')
    assert.equal(typeof pathfinderPkg.Movements, 'function')
    assert.equal(typeof pathfinderPkg.goals.GoalFollow, 'function')
  })

  it('loads Minecraft 26.1 data and does not provide a usable 26.2 data set', () => {
    const data = minecraftData('26.1')
    assert.equal(data.version.minecraftVersion, '26.1')
    assert.equal(minecraftData('26.2'), null)
  })
})
