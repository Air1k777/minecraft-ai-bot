# Architecture

This document describes the current Phase 3 design and the later phases that
are planned but not implemented.

## Current architecture

```
Authorized player chat
        |
        v
Command parser -> authorization / allowlist / rate limit
        |
        +--> direct command ------------------+
        |                                     |
        +--> natural language -> AI layer ----+
                                              |
                                              v
                     Shared action execution -> observations / navigation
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
| `src/minecraft/positions.js` | Converts coordinates into Mineflayer-compatible `Vec3` values |
| `src/minecraft/events.js` | Connection lifecycle and player chat intake |
| `src/minecraft/chatContent.js` | Extracts original player-authored chat content |
| `src/minecraft/chatIntake.js` | Rejects system, empty, or non-chat messages |
| `src/commands/parseCommand.js` | Parses prefixed commands |
| `src/commands/handleCommand.js` | Dispatches direct commands and natural-language requests |
| `src/ai/ollamaClient.js` | Calls the configured Ollama `/api/chat` endpoint |
| `src/ai/interpretInstruction.js` | Builds a prompt and validates one model decision |
| `src/ai/responseSchema.js` | Structured AI action schema and validation |
| `src/ai/systemPrompt.js` | Concise system prompt |
| `src/ai/aiSession.js` | One in-flight request, cancellation, and stale-response protection |
| `src/actions/chat.js` | Sends predefined safe chat |
| `src/actions/movement.js` | Conservative Pathfinder and look/jump helpers |
| `src/actions/manager.js` | Action state, navigation lifecycle, and cancellation |
| `src/actions/executeAction.js` | Shared approved action execution |
| `src/observations/*` | Read-only inventory, equipment, entity, and block observations |
| `src/navigation/*` | Conservative movements, coordinate checks, and recovery |
| `src/security/*` | Authorization, allowlisting, rate limits, chat safety |

There are no memory or task modules yet.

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
4. The UUID must match `OWNER_UUID`. Authorization happens before any AI call.
5. Exact allowlisted commands run immediately and bypass AI.
6. Other prefixed natural-language messages go to the AI interpreter when AI is
   enabled.
7. Ordinary commands are rate limited. `stop` is exempt.
8. Direct commands and validated AI decisions share `executeApprovedAction`.
   Mineflayer methods are never selected from chat text or model output.
9. Observation commands read Minecraft state and do not interrupt navigation.

If original player content or a valid sender UUID cannot be established,
commands stay disabled. The application trusts Paper and ViaProxy to provide
the sender UUID.

## AI integration

Implemented in Phase 2:

- Ollama adapter independent of Mineflayer
- Structured JSON action requests
- Validation of model output against the AI action allowlist
- Offline fallback when the model is unavailable

The AI layer never receives a Mineflayer bot instance. Changing `AI_BASE_URL`
or `AI_MODEL` is enough to point at another local or later remote endpoint.

## Future SQLite integration

Persistent memory for players, bases, discoveries, and previous tasks is planned
for a later phase. No database is created now.

## Future remote AI hosting

The Minecraft bot, ViaProxy, security checks, and later SQLite storage stay on
the Windows computer that hosts the server. Inference can later move to another
computer over a private network such as Tailscale. Remote deployment is not
implemented yet.

## Important decisions

- ViaProxy owns Microsoft authentication to avoid double login.
- Mineflayer uses offline auth only toward the loopback proxy.
- Authorization uses server-provided UUIDs, not usernames or display names.
- Signed-message verification is not required for Phase 1 command authorization.
- Position is omitted from public chat.
- Pathfinder digging, scaffolding, parkour, and 1x1 towers are disabled.
- Unofficial Mineflayer forks were rejected.
