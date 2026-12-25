# Phase 3

Phase 3 adds read-only world awareness and improved Pathfinder navigation.
The bot still cannot mine, place, craft, fight, or remember previous sessions.

## Commands

| Command | Behavior |
|---|---|
| `!bot inventory [item]` | Groups inventory items and optional filters such as `oak_log` or `wood` |
| `!bot equipment` | Reports main hand, offhand, and armor |
| `!bot status` | Reports health, food, and current action |
| `!bot location` | Public dimension acknowledgement; exact coordinates stay in the terminal |
| `!bot players` | Nearby loaded player entities, distances only |
| `!bot mobs` | Nearby loaded creatures, grouped by registry name |
| `!bot find <block>` | Bounded loaded-chunk search |
| `!bot surroundings` | Compact local overview |
| `!bot come` | One-time walk to the owner |
| `!bot goto <x> <y> <z>` | Conservative navigation to validated coordinates |
| `!bot follow` | Continuous owner tracking |
| `!bot stop` | Cancels movement, recovery, and pending AI work |

Observation commands do not interrupt following or navigation.

## Natural-language examples

```
!bot What do you have?
!bot How many oak logs do you have?
!bot What are you holding?
!bot Where are you?
!bot Can you see me?
!bot Are there any zombies nearby?
!bot Find wood
!bot What is around you?
!bot Come here
!bot Follow me
!bot Stay here
```

The AI selects an approved action. JavaScript then reads Minecraft and formats
the factual reply. Model text is never treated as an observation.

## Resource categories

- `wood`: logs, stems, wood, hyphae, and inventory planks
- `iron`: `iron_ore`, `deepslate_iron_ore`, and inventory iron items
- `coal`: `coal_ore`, `deepslate_coal_ore`, and inventory coal
- `food`: items listed in the current Minecraft food registry
- `pickaxe` / `weapon`: maintained suffix mappings

Ore searches report only exposed or otherwise observable ore. Hidden underground
ore is not announced.

## Follow versus come

- `follow` keeps tracking the owner with a dynamic Pathfinder goal.
- `come` snapshots the owner's current position, walks there once, and stops
  after arrival is verified.

Waiting inside follow range is not treated as being stuck.

## Coordinate navigation

`!bot goto` accepts exactly three signed integers. The destination must be in
the current dimension, within `NAVIGATION_MAX_DISTANCE`, loaded, and not inside
known dangerous blocks. Coordinates typed in public chat are visible to other
players. The AI cannot invent coordinates. `goto` remains a direct command.

## Navigation and recovery

Pathfinder remains the only navigation engine. Digging, scaffolding, towers,
parkour, and door opening stay disabled. Ordinary walking, jumping onto
reachable blocks, and sprinting remain enabled.

If the bot is trying to move and makes no meaningful progress for about 5
seconds, it clears controls and requests a fresh route, up to 3 times. After
that it stops and reports that no safe path was found.

`!bot stop` invalidates the current navigation generation, clears goals,
controls, listeners' active objective, and watchdog timers.

## Search and safety limitations

- Only loaded world data is searched.
- Search radius and result counts are bounded.
- Nearby detection is not the same as line of sight, except for ore exposure.
- No hostile mobs currently loaded does not mean the area is safe.
- Citizens NPCs may appear as player entities.
- Hazard avoidance is conservative, not perfect.
- Closed doors are not opened in this phase.

## Configuration

| Variable | Default |
|---|---|
| `OBSERVATION_RADIUS` | 24 |
| `BLOCK_SEARCH_RADIUS` | 16 |
| `MAX_SEARCH_RESULTS` | 8 |
| `NAVIGATION_MAX_DISTANCE` | 64 |
| `NAVIGATION_TIMEOUT_MS` | 60000 |
| `NAVIGATION_STUCK_TIMEOUT_MS` | 5000 |
| `NAVIGATION_MAX_RETRIES` | 3 |

Existing `.env` files keep working because these values have defaults.

## Manual testing checklist

1. Start Paper, ViaProxy, Ollama if used, then `npm.cmd start`.
2. Confirm `!bot inventory`, `!bot equipment`, and `!bot status`.
3. Confirm `!bot location` does not print coordinates in public chat.
4. Confirm `!bot players` and `!bot mobs`.
5. Confirm `!bot find oak_log` and `!bot find iron_ore`.
6. Follow the owner around a wall, tree, and one-block step.
7. Send `!bot come`, then walk away before arrival.
8. Send `!bot goto` to a nearby safe block.
9. Send `!bot inventory` while following.
10. Send `!bot stop` during follow, come, and goto.
11. Confirm a closed door or unreachable ledge fails safely.

## Known limitations

- Live Phase 3 gameplay is unverified in this implementation pass.
- No mining, building, crafting, combat, eating, or chest use.
- No door opening.
- No private coordinate whisper, because that would require a slash command.
