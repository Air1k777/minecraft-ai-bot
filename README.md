# Minecraft AI Bot

Autonomous Minecraft Java bot with explicitly approved actions. The bot connects
to the existing Paper 26.2 server, accepts commands only from one authorized
player UUID, and can interpret natural-language instructions through a local
Ollama model.

## Current status

Phase 1 live connection, chat, and UUID-authorized commands are working in the
operator environment. Phase 2 adds optional natural-language control. Phase 3
adds read-only world awareness and improved navigation. Live Minecraft
observation and navigation still need a gameplay pass after these changes.

## Technology stack

- Node.js 24 LTS is the project target. Mineflayer 4.39.1 requires Node.js 22 or newer.
- ES modules and modern JavaScript
- Mineflayer 4.39.1
- Mineflayer Pathfinder 2.4.5
- vec3 0.1.10, required because Mineflayer `blockAt()` needs `Vec3` positions
- ViaProxy 3.5.1 for protocol translation
- Native Node.js `--env-file` support
- Native Node.js test runner

Phase 2 uses a separately installed Ollama service. SQLite and Tailscale remain
later-phase work and are not installed.

## Requirements

- Windows 11 and PowerShell
- Node.js 22+ (24 LTS recommended) and npm
- 64-bit Java 17 or newer for ViaProxy. Temurin 25 is suitable.
- Existing Paper 26.2 server on `127.0.0.1:25565` with `online-mode=true`
- A separate legitimate Minecraft Java account for the bot
- The bot account must be allowed to join the Paper server
- Ollama, if natural-language control is enabled

Do not modify the Minecraft server, disable online mode, install server plugins,
or give the bot operator permissions.

## Installation

From the project directory:

```powershell
cd C:\Users\Airingas\Desktop\studija\minecraft-ai-bot
npm.cmd install
Copy-Item .env.example .env
```

Edit `.env` and set at least:

- `BOT_USERNAME` to the bot account's Minecraft name
- `OWNER_UUID` after you identify your own UUID
- the `AI_*` values from `.env.example` if you want natural-language control
- the Phase 3 observation and navigation limits from `.env.example` if you want
  to override the safe defaults

Never put a Microsoft password in `.env`.

## ViaProxy setup

Official Mineflayer 4.39.1 supports Minecraft clients through 26.1. The Paper
server is 26.2, so the bot connects through a local ViaProxy instance:

```
Mineflayer 26.1 -> ViaProxy 127.0.0.1:25568 -> Paper 26.2 127.0.0.1:25565
```

1. Create the runtime folder:

```powershell
New-Item -ItemType Directory -Force -Path .\runtime\viaproxy
```

2. Download `ViaProxy-3.5.1.jar` from the official release:
   https://github.com/ViaVersion/ViaProxy/releases/tag/v3.5.1

3. Place the jar at `runtime\viaproxy\ViaProxy-3.5.1.jar`.

4. Confirm the SHA-256 checksum:

```powershell
Get-FileHash -Algorithm SHA256 .\runtime\viaproxy\ViaProxy-3.5.1.jar
```

Expected value:

```
D2E5A69BEA90E3B5D9E1C8BE182070F9AF22B008D1BA2DDAE998BD3961BE660C
```

5. Add the bot Microsoft account through the ViaProxy GUI. Account setup is a
   GUI step; the CLI cannot add accounts.

```powershell
cd .\runtime\viaproxy
java -jar .\ViaProxy-3.5.1.jar
```

In the Accounts tab, add the bot account with Microsoft device login. Do not
enter the password into this project. After the account is saved, close the GUI.

6. Start the proxy in headless CLI mode:

```powershell
cd C:\Users\Airingas\Desktop\studija\minecraft-ai-bot
powershell -ExecutionPolicy Bypass -File .\scripts\start-viaproxy.ps1
```

The script binds only to `127.0.0.1:25568`, disables frontend online mode, and
uses the saved ViaProxy account to join the online-mode Paper server. Keep this
window open.

If a CLI flag is rejected, run:

```powershell
java -jar .\runtime\viaproxy\ViaProxy-3.5.1.jar cli --extended-help
```

and compare the output with `scripts\start-viaproxy.ps1`. Do not invent flags.

## Authentication

ViaProxy owns Microsoft authentication. Mineflayer connects to the local proxy
with `BOT_AUTH=offline` so the account is not authenticated twice.

Because the proxy accepts unauthenticated local clients, it must stay on
loopback. Any local process that can reach `127.0.0.1:25568` could use the
authenticated proxy session. Do not bind ViaProxy to `0.0.0.0` or a LAN address.

## Identify your UUID

The bot will not authorize the first player who speaks. Identify your UUID first:

```powershell
npm.cmd run identify
```

Join the server with your normal Minecraft client, send a public chat message,
and copy the UUID printed in the bot console. Put that value in `OWNER_UUID`.
Stop identify mode with Ctrl+C.

Identify mode prints player chat and the sender UUID. It does not execute
commands or authorize anyone.

You can also read your UUID from the Paper server log after you join.

## Start and stop

Start ViaProxy first, then:

```powershell
npm.cmd start
```

Development watch mode:

```powershell
npm.cmd run dev
```

Stop the bot with Ctrl+C. Stop ViaProxy with Ctrl+C in its own window.

There is no automatic reconnect in Phase 1. Restart the bot manually after a
disconnect.

## Minecraft commands

Only the configured `OWNER_UUID` may use these public chat commands:

| Command | Behavior |
|---|---|
| `!bot help` | Lists available commands |
| `!bot status` | Reports health, food, and current action from live bot state |
| `!bot hello` | Sends a predefined greeting |
| `!bot inventory [item]` | Reports grouped inventory counts from Mineflayer |
| `!bot equipment` | Reports held items and armor |
| `!bot location` | Acknowledges the dimension publicly and logs exact coordinates locally |
| `!bot players` | Reports nearby player entities without precise coordinates |
| `!bot mobs` | Reports nearby loaded creatures |
| `!bot find <block>` | Searches loaded blocks in a bounded radius |
| `!bot surroundings` | Reports a compact local overview |
| `!bot jump` | Performs one jump and releases the jump control |
| `!bot look` | Looks at the authorized player if they are visible |
| `!bot follow` | Continuously follows the authorized player |
| `!bot come` | Walks to the owner once and stops on arrival |
| `!bot goto <x> <y> <z>` | Navigates to validated coordinates in the current dimension |
| `!bot stop` | Immediately cancels movement, following, and recovery |

Commands are accepted only from public player chat sent by `OWNER_UUID`.
The bot uses the original player-authored message, not LPC or other unsigned
formatting. System announcements, other players, and the bot's own messages are
ignored. `!bot stop` is never blocked by the ordinary rate limit, but it still
requires the owner UUID. Ctrl+C remains available locally.

When `AI_ENABLED=true`, other `!bot` messages such as `!bot come with me` are
sent to Ollama. Direct commands still bypass the model. Ordinary chat without
`!bot` is ignored. Observation commands work while the bot is following or
navigating. `!bot goto` coordinates typed in public chat are visible to other
players.

## Local AI

Install Ollama separately and keep it on a private endpoint. The bot uses
`POST /api/chat` and does not install an Ollama SDK.

Add the `AI_*` values from `.env.example` to your existing `.env` file. Do not
replace the whole file if it already contains your bot settings.

Optional smoke test, without Minecraft:

```powershell
npm.cmd run test:ai
```

## Tests

```powershell
npm.cmd test
npm.cmd run check
npm.cmd run test:ai
```

## Troubleshooting

- `node: .env: not found`: copy `.env.example` to `.env`.
- `BOT_USERNAME is required`: set the bot account name in `.env`.
- `OWNER_UUID is required`: run `npm.cmd run identify` and configure your UUID.
- `Connection refused`: start Paper, then ViaProxy, then the bot.
- Bot cannot join 26.2 directly: keep `PROXY_ENABLED=true` and `MC_CLIENT_VERSION=26.1`.
- Commands are ignored: confirm the sender UUID matches `OWNER_UUID` and that
  the original player message starts with `!bot`. Run `npm.cmd run identify` to
  copy the UUID.
- Microsoft login: complete device login in the ViaProxy GUI, not in Mineflayer.

## Install on another computer

1. Install Node.js 24 LTS and 64-bit Java 17+.
2. Copy the repository without `node_modules`, `.env`, or `runtime`.
3. Run `npm.cmd install`.
4. Repeat the ViaProxy, `.env`, and UUID steps on that computer.
5. Point `MC_SERVER_HOST` and `MC_SERVER_PORT` at the Paper server.

## Known limitations

- Live natural-language, observation, and navigation behavior still needs a
  gameplay pass.
- Mineflayer cannot natively join Minecraft 26.2.
- Pathfinder hazard avoidance is conservative, not perfect.
- Follow and come require the owner to be visible to the bot.
- Searches only see loaded chunks and a bounded radius.
- Ore searches report only blocks with Mineflayer line of sight.
- `goto` requires a loaded, standable destination with supporting terrain and enough vertical clearance.
- Citizens NPCs may appear as player entities and cannot be identified reliably.
- Commands are accepted only from public player chat whose sender UUID matches
  `OWNER_UUID`. The application trusts Paper and ViaProxy to provide that UUID.
- The unauthenticated local proxy session is a local-process risk.
- The AI can only choose approved observation and movement actions. Building,
  mining, and memory are not implemented.

See `docs/architecture.md`, `docs/security.md`, `docs/phase-1.md`,
`docs/phase-2.md`, and `docs/phase-3.md` for details.
