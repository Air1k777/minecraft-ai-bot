# Architecture

This document describes the Phase 1 design and the later phases that are planned
but not implemented.

## Current architecture

```
Authorized player chat
        |
        v
Command parser -> authorization / allowlist / rate limit
        |
        v
Action manager -> Mineflayer + Pathfinder
        |
        v
Local ViaProxy (127.0.0.1:25568)
        |
        v
Existing Paper 26.2 server (127.0.0.1:25565)
```

ViaProxy is required because official Mineflayer 4.39.1 supports clients through
26.1. Changing `MC_CLIENT_VERSION` to `26.2` does not add protocol support.
Installed `minecraft-data` 3.120.0 lists 26.2 protocol metadata, but
`minecraft-data('26.2')` returns no usable data set, and Mineflayer still
rejects versions newer than 26.1.

## Module responsibilities

| Module | Responsibility |
|---|---|
| `src/index.js` | Loads configuration, creates the bot, and handles shutdown |
| `src/identify.js` | Connects without commands so the owner UUID can be copied |
| `src/config.js` | Validates environment configuration |
| `src/logger.js` | Console logging and untrusted text sanitization |
| `src/minecraft/createBot.js` | Creates the Mineflayer client and loads Pathfinder |
| `src/minecraft/events.js` | Connection lifecycle and player chat intake |
| `src/minecraft/chatContent.js` | Extracts original player-authored chat content |
| `src/minecraft/chatIntake.js` | Rejects system, empty, or non-chat messages |
| `src/commands/parseCommand.js` | Parses prefixed commands |
| `src/commands/handleCommand.js` | Dispatches allowlisted commands |
| `src/actions/chat.js` | Sends predefined safe chat |
| `src/actions/movement.js` | Conservative Pathfinder and look/jump helpers |
| `src/actions/manager.js` | Phase 1 action state and cancellation |
| `src/security/*` | Authorization, allowlisting, rate limits, chat safety |

There are no AI, memory, or task modules in Phase 1.

## Startup flow

1. `npm.cmd start` loads `.env` through Node.js `--env-file`.
2. Configuration is validated. Missing `OWNER_UUID` fails closed.
3. Mineflayer connects to ViaProxy with offline auth and client version 26.1.
4. ViaProxy authenticates to Paper with the saved Microsoft account.
5. On spawn, conservative Pathfinder settings are applied.

## Connection flow

- Login logs authentication completion.
- Spawn and respawn reset action state and log position locally.
- Death and disconnect cancel movement.
- Kick reasons and connection errors are logged without secrets.
- Ctrl+C stops actions and quits the bot.
- Automatic reconnect is not implemented.

## Command and authorization flow

1. Only Mineflayer `message` events with position `chat` are considered.
2. Original player-authored content is extracted. Unsigned LPC formatting and
   decorated display names are ignored.
3. The sender UUID from the chat event is required.
4. The UUID must match `OWNER_UUID`.
5. The command must be on the allowlist.
6. Ordinary commands are rate limited. `stop` is exempt.
7. The action manager executes a predefined function. Mineflayer methods are
   never selected from chat text.

If original player content or a valid sender UUID cannot be established,
commands stay disabled. The application trusts Paper and ViaProxy to provide
the sender UUID.

## Future AI integration

Planned, not implemented:

- Ollama adapter independent of Mineflayer
- Structured JSON action requests
- Validation of model output against the same allowlist
- Offline fallback when the model is unavailable

The AI layer must never receive a Mineflayer bot instance.

Future configuration may include `AI_PROVIDER`, `AI_MODEL`, `AI_BASE_URL`, and
`AI_TIMEOUT_MS`. Changing the model or host computer should require only those
settings.

## Future SQLite integration

Persistent memory for players, bases, discoveries, and previous tasks is planned
for a later phase. No database is created now.

## Future remote AI hosting

The Minecraft bot, ViaProxy, security checks, and later SQLite storage stay on
the Windows computer that hosts the server. Inference can later move to another
computer over a private network such as Tailscale. That work is not part of
Phase 1.

## Important decisions

- ViaProxy owns Microsoft authentication to avoid double login.
- Mineflayer uses offline auth only toward the loopback proxy.
- Authorization uses server-provided UUIDs, not usernames or display names.
- Signed-message verification is not required for Phase 1 command authorization.
- Position is omitted from public chat.
- Pathfinder digging, scaffolding, parkour, and 1x1 towers are disabled.
- Unofficial Mineflayer forks were rejected.
