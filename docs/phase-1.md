# Phase 1

## Implemented functionality

- Configuration loading and validation
- ViaProxy-oriented connection settings
- Connection lifecycle logging
- UUID authorization from server-provided player chat events
- Prefixed chat commands
- Conservative Pathfinder movement
- Follow, look, jump, and emergency stop
- UUID identification mode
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
9. Confirm LPC-formatted owner commands still run from the original message.
10. Kill or disconnect the bot and confirm actions stop.
11. Stop the bot with Ctrl+C.

## Expected behavior

- Only public player chat from the configured owner UUID can issue commands.
- Commands are read from the original player message, not from LPC prefixes or
  other unsigned formatting.
- System messages cannot issue commands.
- Follow stays near the owner and stops if the owner disappears.
- Stop works during follow.
- The bot does not break or place blocks during Phase 1 movement.
- Public status does not include coordinates.

## Known compatibility limitations

- Mineflayer 4.39.1 latest supported client is 26.1.
- Paper 26.2 requires ViaProxy.
- ViaProxy account setup requires the GUI once.
- Chat signing toward Paper is handled by ViaProxy when `chat-signing` is enabled.
- Command authorization trusts Paper and ViaProxy to provide the sender UUID.

## Outstanding issues

- Live connection and chat receipt have been observed by the operator.
- Live command execution, movement, and following still need verification after
  UUID-only authorization.
- `npm audit` reports moderate transitive `uuid` advisories.
- This implementation environment had Node.js 22.17.0 on PATH; the project
  target remains Node.js 24 LTS.

## Criteria for completing Phase 1

Phase 1 is complete only after live verification of:

- ViaProxy startup and loopback binding
- Microsoft authentication through ViaProxy
- Bot spawn on Paper 26.2
- Owner command authorization from the owner UUID
- Jump, look, follow, and stop
- Rejection of unauthorized commands
