# AGENTS.md

Permanent instructions for AI coding agents working on this repository.

Read this file before modifying any code.

## Project purpose

This repository contains an autonomous Minecraft Java bot controlled through
explicitly approved application functions. Later phases will add local AI
planning, persistent memory, and remote inference. The bot must never receive
unrestricted control of the host machine, the Minecraft server, or Mineflayer
internals.

## Current development phase

**Phase 3A/3B — world awareness and intelligent navigation.** Phase 1
connection, authorization, prefixed commands, and emergency stop remain
required. Phase 2 natural-language interpretation remains required. Phase 3
adds read-only observations and improved Pathfinder navigation. Do not
implement mining, building, crafting, combat, memory, or later phases unless
the user explicitly requests that phase.

## Technology stack

- Node.js (project target: 24 LTS; Mineflayer requires Node.js >= 22)
- Modern JavaScript with ES modules
- Mineflayer and Mineflayer Pathfinder
- vec3, declared directly because Mineflayer world APIs require Vec3 positions
- ViaProxy for protocol translation while Mineflayer lacks native 26.2 support
- Native Node.js environment variables (`--env-file`)
- Native Node.js test runner
- Native Node.js `fetch` for the configured Ollama HTTP API

Do not install or implement yet: SQLite, Tailscale, Docker, TypeScript,
LangChain, Express, an Ollama SDK, or general-purpose AI agent frameworks.

## Architecture boundaries

Keep these responsibilities independent:

- **Minecraft layer** (`src/minecraft/`): connection, authentication integration,
  lifecycle, Mineflayer and Pathfinder setup.
- **Actions layer** (`src/actions/`): predefined Minecraft capabilities only.
- **Security layer** (`src/security/`): authorization, allowlisting, validation,
  rate limiting, emergency stop.
- **Commands layer** (`src/commands/`): parse and dispatch prefixed chat commands
  through the security layer.
- **AI layer** (`src/ai/`): Ollama communication, prompt construction, and
  structured response validation.
- **Observation layer** (`src/observations/`): read-only Minecraft state.
- **Navigation layer** (`src/navigation/`): conservative movement settings,
  coordinate checks, and stuck recovery.

Future layers (memory, tasks) must be added as separate modules. The AI
layer must never receive a Mineflayer bot instance.

Do not create empty placeholder modules for unimplemented phases.

## Coding conventions

- Prefer simple, readable, explicit code.
- Keep functions small and focused.
- Prefer small modules over large files.
- Avoid unnecessary classes, abstractions, and global mutable state.
- Use async/await where appropriate.
- Prefer event-driven behavior over polling.
- Clean up listeners and timers on disconnect, respawn, stop, and shutdown.
- Separate configuration from application logic.
- Add JSDoc only when it explains intent that the code does not already show.
- Match the existing module style before introducing a new pattern.

## Security requirements

Default deny. Unknown actions and commands must be rejected.

Treat Minecraft chat, player names, signs, books, item names, server messages,
and any future model output as untrusted.

Forbidden at runtime for Minecraft-controlled inputs:

- `eval`, `Function`, dynamic code execution
- shell, PowerShell, or arbitrary child processes
- arbitrary filesystem or network access
- Minecraft server slash commands or console access
- reading authentication tokens
- `bot[userProvidedAction](...)` or any dynamic Mineflayer dispatch
- forwarding unrestricted chat to `bot.chat()`
- sending outgoing messages that start with `/`

Use explicit action registration. Never weaken security to make a feature work.

Emergency stop (`!bot stop`) must always be available to the authorized owner,
must not require AI approval, and must not be blocked by ordinary rate limits.

## Player authorization

Authorize commands only by the sender UUID supplied by the player chat event.
That UUID must match `OWNER_UUID`. Usernames, display names, and formatted chat
text are never identity.

The application trusts the configured Paper server and local ViaProxy to provide
sender identity. Minecraft signed-message verification is not required for
command authorization. Server authentication must remain enabled. ViaProxy must
remain bound to loopback.

A compromised server, proxy, or plugin could impersonate an authorized player
under this trust model. Independent signed-message verification may be revisited
later.

## Dependency management

- Install only reviewed, official packages required by the current phase.
- Pin exact direct dependency versions.
- Do not install unofficial Mineflayer forks or patch `node_modules`.
- Do not run `npm audit fix --force`.
- Do not install packages globally.
- Explain why each new direct dependency is required.

## Performance principles

- Avoid unnecessary loops, polling, and timers.
- Do not create duplicate navigation goals, listeners, or follow loops.
- Repeated follow commands must be idempotent.
- Stopping must be idempotent.

## Documentation requirements

Every implemented feature must be documented.

Update the relevant files when behavior changes:

- `README.md`
- `docs/architecture.md`
- `docs/security.md`
- `docs/phase-1.md`
- `docs/phase-2.md`
- `docs/phase-3.md`

Distinguish implemented behavior from planned behavior. Do not claim live
Minecraft testing that was not performed.

## Testing requirements

- Use `node:test` and `node:assert`.
- Add or update tests for configuration, command parsing, authorization,
  rate limiting, stop/cancel behavior, and safe chat.
- Run `npm.cmd test` and `npm.cmd run check` before reporting completion.
- Never claim untested live gameplay works.

## Reviewing existing code

1. Read this file.
2. Read the relevant existing implementation.
3. Reuse existing helpers instead of duplicating logic.
4. Keep the change inside the requested scope.
5. Avoid drive-by rewrites.

## Introducing new features

- Confirm the feature belongs to the current requested phase.
- Register new actions explicitly in the allowlist.
- Validate every argument.
- Document the feature and its security impact.
- Add tests for allow and deny paths.

## Prohibited implementation patterns

- Dynamic execution of generated code
- Runtime command execution systems
- Auto-authorizing the first player who speaks
- Username-only authorization when UUID identity is required
- Falling back to insecure auth when identity cannot be verified
- Binding an unauthenticated ViaProxy to `0.0.0.0` or a LAN address
- Asking for Microsoft account passwords
- Logging tokens, session files, or `.env` secrets

## Minecraft compatibility

- Target server: existing Paper 26.2, `online-mode=true`.
- Do not modify the Minecraft server directory, `server.properties`, plugins,
  world files, or operator permissions.
- Do not downgrade Minecraft.
- Mineflayer 4.39.1 supports clients through 26.1. Native 26.2 support is not
  available in the official release. Use ViaProxy unless official Mineflayer
  support for 26.2 is later verified.
- Do not assume that changing a version string creates protocol support.

## Configuration management

- Load configuration from environment variables.
- Keep secrets out of Git.
- Validate configuration at startup and fail with clear, non-sensitive errors.
- Do not introduce unused configuration options.

## Authentication and secrets

- ViaProxy owns Microsoft authentication for the online-mode Paper server.
- Mineflayer connects to the local proxy with offline auth to avoid double
  authentication.
- Store ViaProxy account data only in the ignored `runtime/viaproxy/` directory.
- Never commit `.env`, jars, tokens, or account saves.

## Incomplete work

If work cannot be finished, leave a concise checklist of completed work,
remaining work, decisions, and blockers. Do not report success for unverified
live connection, authentication, chat, movement, or following.

## Minecraft server preservation

Preserve the existing Minecraft server exactly as configured. All compatibility
functionality must run independently of the server.
