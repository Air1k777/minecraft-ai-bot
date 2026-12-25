# Phase 1

## Implemented functionality

- Configuration loading and validation
- ViaProxy-oriented connection settings
- Connection lifecycle logging
- UUID authorization with signed-chat verification
- Prefixed chat commands
- Conservative Pathfinder movement
- Follow, look, jump, and emergency stop
- UUID identification mode
- Temporary identify-mode diagnostics for signed-chat verification
- Automated tests for security and command behavior

## Manual testing checklist

Complete this only after ViaProxy and `.env` are configured.

1. Start Paper, then ViaProxy, then `npm.cmd start`.
2. Confirm the bot joins with the bot account name.
3. Confirm the console shows login, spawn, and position.
4. Send `!bot help` from the owner account.
5. Send `!bot hello`, `!bot status`, `!bot jump`, and `!bot look`.
6. Send `!bot follow`, walk away, then `!bot stop`.
7. Confirm a second player cannot control the bot.
8. Confirm ordinary chat without `!bot` is ignored.
9. Confirm the console reports verified chat. If verification is missing,
   commands must stay disabled.
10. Kill or disconnect the bot and confirm actions stop.
11. Stop the bot with Ctrl+C.

## Expected behavior

- Only verified signed chat from the configured owner UUID can issue commands.
- Unverified chat, unsigned replacement content, and system messages cannot issue commands.
- Follow stays near the owner and stops if the owner disappears.
- Stop works during follow.
- The bot does not break or place blocks during Phase 1 movement.
- Public status does not include coordinates.

## Known compatibility limitations

- Mineflayer 4.39.1 latest supported client is 26.1.
- Paper 26.2 requires ViaProxy.
- ViaProxy account setup requires the GUI once.
- Sender UUID and signed-chat verification preservation through ViaProxy must be confirmed live.
- Chat signing toward Paper is handled by ViaProxy when `chat-signing` is enabled.
- If ViaProxy does not preserve Mineflayer `verified=true` for owner chat,
  actionable commands remain disabled.

## Outstanding issues

- Live connection and chat receipt have been observed by the operator. Signed-chat
  verification currently reports `unverified` for owner chat and is under diagnosis.
- Live movement and following are unverified.
- `npm audit` reports moderate transitive `uuid` advisories.
- This implementation environment had Node.js 22.17.0 on PATH; the project
  target remains Node.js 24 LTS.

## Criteria for completing Phase 1

Phase 1 is complete only after live verification of:

- ViaProxy startup and loopback binding
- Microsoft authentication through ViaProxy
- Bot spawn on Paper 26.2
- Owner command authorization from verified signed chat
- Jump, look, follow, and stop
- Rejection of unauthorized commands
