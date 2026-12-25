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
- AI output

The Minecraft server directory is out of scope and must not be modified.

## Allowed capabilities

Approved commands:

- `help`, `status`, `hello`, `inventory`, `equipment`, `location`, `players`,
  `mobs`, `find`, `surroundings`, `jump`, `look`, `follow`, `come`, `goto`,
  `stop`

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
- Paper must keep `online-mode=true`.
- ViaProxy must remain bound to loopback.

## Configuration protection

Startup validation rejects missing owner configuration, invalid ports, and a
non-loopback proxy host. Error messages do not echo secret values.

## Player authorization

Only `OWNER_UUID` may control the bot. Usernames and display names are not
accepted as identity. The owner UUID cannot be supplied inside a chat message.

Actionable chat is accepted only when all of these are true:

- The Mineflayer `message` event position is `chat`
- Original player-authored content is available
- The sender UUID from the chat event is present and valid
- The sender UUID matches `OWNER_UUID`

The application trusts the configured Paper server, its plugins, and the local
ViaProxy instance to provide sender identity. Minecraft signed-message
verification is not required for command authorization.

This UUID trust model is weaker than independently verified signed messages. A
compromised server, proxy, or plugin could impersonate an authorized player.

LPC and other unsigned formatting may change how a message is displayed. Command
execution uses the original player-authored text only. Unsigned replacement
content is ignored and is never parsed for commands. System messages and server
announcements are ignored. The bot's own messages are ignored.

`npm.cmd run identify` prints player chat and sender UUIDs. It does not
authorize anyone or execute commands.

Ctrl+C remains a local emergency stop.

Minecraft permissions and later AI tool permissions remain separate security
boundaries. Independent signed-message verification may be revisited in a future
security improvement.

## Emergency stop

`!bot stop` cancels Pathfinder goals, recovery, pending AI work, clears control
states, and resets action state. It does not require AI approval and is exempt
from ordinary rate limits.

Exact coordinates stay in the local terminal. Public chat does not include
the bot's precise position or other players' coordinates.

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
`mineflayer-pathfinder@2.4.5`, and `vec3@0.1.10`. `vec3` is declared directly
because Mineflayer world lookups require `Vec3` instances with `floored()`.

Phase 1 does not use Mineflayer Microsoft login, which reduces exposure to that
auth path, but the vulnerable transitive packages are still installed.

## AI prompt injection protection

AI output is untrusted JSON. The model may select only approved observation
and movement actions. Unknown actions, extra properties, unexpected arguments,
and malformed responses are rejected. Model text never becomes code, shell
commands, Mineflayer property names, or invented observation results. The AI
cannot supply navigation coordinates.

The Ollama endpoint comes only from configuration. Player messages cannot
change it. Unauthorized chat is never sent to Ollama. Generated replies are
validated before public chat and cannot start with `/` or the command prefix.

`!bot stop` cancels in-flight AI work and discards late responses.
