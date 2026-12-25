# Phase 2

Phase 2 adds optional natural-language control through a configured Ollama
endpoint. Phase 1 commands, authorization, and emergency stop remain in place.

## Architecture

```
Authorized !bot chat
        |
        +--> direct command? --> existing action manager
        |
        +--> natural language --> AI interpreter --> validated action
                                      |
                                      v
                               existing action manager
```

The AI layer never receives a Mineflayer bot instance. It receives only the
player instruction and a small state snapshot: health, food, and current action.

## Requirements

- Ollama installed and running
- A pulled model, currently tested by the operator as `qwen3:4b`
- The `AI_*` values added to the existing `.env` file

The application can start if Ollama is unavailable. Direct commands still work.

## Configuration

| Variable | Purpose |
|---|---|
| `AI_ENABLED` | Turns natural-language interpretation on or off |
| `AI_PROVIDER` | Must be `ollama` |
| `AI_BASE_URL` | HTTP or HTTPS Ollama endpoint |
| `AI_MODEL` | Model name |
| `AI_THINKING` | Passes Ollama `think` |
| `AI_TEMPERATURE` | Sampling temperature |
| `AI_TIMEOUT_MS` | Request timeout |
| `AI_MAX_OUTPUT_TOKENS` | Ollama `num_predict` |

Change the model or move inference to another computer by editing these values
only. Do not put the endpoint in chat or model output.

## Natural-language examples

```
!bot Come with me
!bot Follow me please
!bot Wait here
!bot Can you jump?
!bot Look at me
!bot How much health do you have?
!bot What are you doing?
!bot Hello, my friend!
!bot Can you build me a house?
```

Unsupported requests should produce an honest conversational reply and no new
Minecraft capability.

## Response schema

```json
{
  "action": "follow",
  "reply": "Sure, I'll follow you!"
}
```

Phase 2 actions were `follow`, `stop`, `jump`, `look`, `status`, and `none`.
Phase 3 adds observation and `come` actions. See `docs/phase-3.md`.

The application validates this JSON independently of Ollama. Follow and look
always target the original authorized sender.

## Authorization and security

- Identity is checked before any Ollama request.
- Unauthorized players never trigger AI.
- Model output is untrusted.
- The model cannot choose another player, coordinates, or arbitrary arguments.
- Generated replies cannot start with `/` or the command prefix.
- Direct commands bypass AI.

## Emergency stop and concurrency

Only one AI request may run at a time. `!bot stop` bypasses AI, cancels the
in-flight request, and discards any late response. A later AI follow cannot
start after stop.

Pending AI work is also cancelled on death, respawn, disconnect, owner leave,
and shutdown.

## Offline behavior

If Ollama is down or times out, the bot stays connected, does not guess an
action, and replies that it is having trouble thinking. Later requests can
succeed if Ollama returns.

## Manual testing

1. Add the `AI_*` values to `.env`.
2. Start Ollama, Paper, and ViaProxy.
3. Run `npm.cmd run test:ai`.
4. Run `npm.cmd start`.
5. Confirm `!bot follow` still works immediately.
6. Send `!bot come with me` and confirm the bot follows.
7. Send `!bot come with me`, then `!bot stop` before the AI reply arrives.
8. Confirm the bot stays stopped.
9. Stop Ollama and confirm direct commands still work.

## Known limitations

- No conversation memory.
- No mining, crafting, building, farming, or combat.
- One in-flight AI request.
- Live Minecraft AI conversation is unverified in this implementation pass.
