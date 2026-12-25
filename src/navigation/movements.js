import pathfinderPkg from 'mineflayer-pathfinder'

const { Movements } = pathfinderPkg

const HAZARD_BLOCKS = [
  'fire',
  'soul_fire',
  'lava',
  'cactus',
  'magma_block',
  'sweet_berry_bush',
  'powder_snow',
  'campfire',
  'soul_campfire',
  'cobweb'
]

/**
 * Applies conservative Pathfinder movement settings verified against
 * mineflayer-pathfinder 2.4.5. Digging, scaffolding, parkour, towers, and
 * door opening stay disabled. Ordinary walking, jumping, and sprinting remain.
 *
 * @param {import('mineflayer').Bot} bot
 * @param {{ searchRadius?: number }} [options]
 */
export function configureConservativeMovements (bot, options = {}) {
  const movements = new Movements(bot)
  movements.canDig = false
  movements.allow1by1towers = false
  movements.allowParkour = false
  movements.allowSprinting = true
  movements.allowFreeMotion = false
  movements.canOpenDoors = false
  movements.scafoldingBlocks = []
  movements.maxDropDown = 3
  movements.infiniteLiquidDropdownDistance = false
  movements.liquidCost = 8

  for (const name of HAZARD_BLOCKS) {
    const block = bot.registry?.blocksByName?.[name]
    if (block) {
      movements.blocksToAvoid.add(block.id)
    }
  }

  bot.pathfinder.setMovements(movements)
  if (bot.pathfinder && Number.isFinite(options.searchRadius)) {
    bot.pathfinder.searchRadius = options.searchRadius
  }
}

export function movementsAreConservative (movements) {
  return Boolean(
    movements &&
    movements.canDig === false &&
    movements.allow1by1towers === false &&
    movements.allowParkour === false &&
    movements.canOpenDoors === false &&
    Array.isArray(movements.scafoldingBlocks) &&
    movements.scafoldingBlocks.length === 0
  )
}
