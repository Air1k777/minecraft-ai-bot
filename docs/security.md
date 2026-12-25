# Security

Security is enforced in application code. Prompt instructions are not a control.

## Security boundaries

Trusted operator actions:

- Editing `.env`
- Starting ViaProxy with the reviewed PowerShell script
- Starting or stopping the Node.js process

Untrusted runtime inputs:

- Minecraft chat
- Player names and UUIDs from packets
- Server messages
- Future AI output

The Minecraft server directory is out of scope and must not be modified.

## Allowed capabilities

Phase 1 allowlist:

- `help`, `status`, `hello`, `jump`, `look`, `follow`, `stop`

Unknown commands are rejected.

## Forbidden capabilities

The bot runtime must not provide:

- Arbitrary JavaScript execution
- Shell or PowerShell execution
- Arbitrary filesystem or HTTP access
- Minecraft slash commands or console access
- Dynamic Mineflayer dispatch such as `bot[userInput]()`
- Unrestricted forwarding of chat to `bot.chat()`

Outgoing chat is limited to predefined strings and cannot start with `/`.

## Authentication handling

- ViaProxy stores the bot Microsoft account in `runtime/viaproxy/`.
- Mineflayer does not perform Microsoft login while the proxy is enabled.
- Microsoft passwords are never requested or stored by this project.
- `.env`, jars, and ViaProxy saves are gitignored.

## Configuration protection

Startup validation rejects missing owner configuration, invalid ports, and a
non-loopback proxy host. Error messages do not echo secret values.

## Player authorization

Only `OWNER_UUID` may control the bot. Usernames and display names are not
accepted as identity. A sender UUID alone is not enough.

Actionable chat is accepted only when all of these are true:

- The Mineflayer `message` event position is `chat`
- The fourth event argument, `verified`, is exactly `true`
- The command text comes from signed player-authored content
- The sender UUID matches `OWNER_UUID`

Mineflayer 4.39.1 / minecraft-protocol represent 26.1 chat as:

- `plainMessage`: signed player-authored text
- `unsignedContent`: optional server replacement text
- `verified`: `true` only when a signature is present, no unsigned replacement
  exists, and session validation succeeds

Unsigned replacement content is never used as a command source. If signed and
unsigned content disagree, the message is rejected. System messages and server
announcements are ignored. Missing, failed, or unverifiable signatures disable
actionable chat. The bot does not fall back to UUID-only authorization if
ViaProxy fails to preserve verification.

`npm.cmd run identify` prints UUIDs and verification status. It does not
authorize anyone or execute commands. Identify mode also prints temporary
chat-verification diagnostics: packet type, protocol version, and whether a
signature, unsigned replacement, sender UUID, chat session, public key, valid
timestamp, and chain integrity are present. Those logs never include raw
signatures, cryptographic keys, tokens, or complete packets.

Ctrl+C remains a local emergency stop and does not depend on chat verification.

## Emergency stop

`!bot stop` cancels Pathfinder goals, clears control states, and resets action
state. It does not require AI approval and is exempt from ordinary rate limits.

## Runtime permission limitations

The Node.js process still has the permissions of the Windows user who starts it.
The application simply does not expose those capabilities to Minecraft chat.

## Running without Docker

The bot runs directly on Windows. A compromised dependency or local process
could access files available to that user. Use a dedicated non-administrator
Windows account if possible, keep the proxy on loopback, and do not run the bot
as Administrator.

## Dependency security findings

`npm audit` reported 6 moderate findings from transitive `uuid` packages used by
Mineflayer authentication libraries (`GHSA-w5hq-g745-h8pq`). The suggested
`npm audit fix --force` would install an incompatible ancient Mineflayer and was
not run. Direct dependencies remain pinned to `mineflayer@4.39.1` and
`mineflayer-pathfinder@2.4.5`.

Phase 1 does not use Mineflayer Microsoft login, which reduces exposure to that
auth path, but the vulnerable transitive packages are still installed.

## Future AI prompt injection protection

Later AI output must be treated as untrusted JSON and passed through the same
allowlist, argument validation, and emergency stop path. Model text must never
become code, shell commands, or Mineflayer property names.
