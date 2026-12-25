# Novogent on Hermes

## Scope

Use when a Novogent capability may already exist in Hermes (the Hermes-first rung check), or when changing packages/hermes: gateway attach and the single-use ticket, served gateway methods, zod results, event mapping, Bot Mode profiles and the Bot Chat, the development Hermes and fake model, the contract check, a Hermes update or Novogent's Hermes plugin in hermes-plugin/. The oRPC procedure that exposes a Hermes result is [api](api.md), the screens that show it are [web-ui](web-ui.md) or [mobile](mobile.md), and installing Hermes on a company machine is [operations](operations.md).

Inputs are the capability or connection change, the Bot (Hermes profile) involved, the installed Hermes version with its docs under `~/.hermes/hermes-agent/apps/docs/content/en/`, and the gateway methods and events needed. Output is a capability placed on the lowest working rung of the ladder, or a `packages/hermes` change verified by `pnpm hermes:contract` against the development Hermes. Every Hermes call stays on the server ([ADR-007](../decisions/007-server-only-connection-through-the-installed-gateway-client.md)).

## Procedure

1. Walk the [Hermes-first ladder](hermes/ladder.md) before writing code: a Hermes API or feature, a catalog plugin, Novogent's Hermes plugin, the Novogent server, `packages/core`, platform code. Read the installed version's docs and source, record the rung and its evidence for the commit message ([ADR-006](../decisions/006-hermes-first-for-capabilities.md)), and delete Novogent's copy when Hermes covers it.
2. Read the [connection architecture](hermes/architecture.md), then the owner: `pnpm ctx unit @novogent/hermes`, `packages/hermes/src/connection.ts`, `schemas.ts`, `events.ts`, and its consumers through `pnpm ctx consumers BotConnection`. Run `pnpm ctx recall packages/hermes` for recorded traps.
3. For a gateway method, confirm in the installed `developer-guide/programmatic-integration.md` lists that the shared gateway serves it at this version. A refused method (`-32601`) or one answered only by an older handler is not a contract to build on without a named fallback. Follow [gateway methods and events](hermes/gateway-methods.md): call it through `BotConnection.request` with a zod schema in `schemas.ts`, parse every result, and map a new event in `normalizeEvent` before api exposes it.
4. Keep Bot Mode ([ADR-008](../decisions/008-a-bot-is-a-profile-with-one-bot-chat.md)): resolve the company Bot ID to one home and profile; validate the profile name before it reaches `hermes -p`; find the Bot Chat by exact title through `session.list` on every open and create it only when none exists; never store or return a session id as a Bot's identity. Discover profiles independently in each home through `profiles.list`.
5. Treat the attach ticket as single-use authority. It leaves `hermes gateway attach --json` stdout only inside the grant handed to Hermes's own client. Never log, print, persist or return it, or put the attach stdout or the subprotocol list into an error or log line.
6. Work only against the development Hermes ([ADR-009](../decisions/009-development-against-the-development-hermes.md)): `pnpm dev:setup-hermes` once, the fake model running, and `HERMES_HOME` and `NOVOGENT_WORKSPACE` pointing at `.dev/hermes` and `.dev/workspace`. `pnpm hermes:contract` sets both itself, and the contract script refuses any other Hermes home. The separate two-home check may also use the exact second fixture in ADR-009. Verify both homes, locks, workspaces and fake providers before attach.
7. After a change to `packages/hermes` or any Hermes update, follow [development and updates](hermes/development-and-updates.md): run the contract against the development home, then `pnpm --filter @novogent/hermes check-types` and the consumers' checks, and record the Hermes version that passed.
8. For Novogent's Hermes plugin (`hermes-plugin/`, Python), confirm the lower rungs fail first, then follow the [ladder reference](hermes/ladder.md) for its routes, modules and checks, and the [notes of a Google Meet call](hermes/meetings.md), the [mailbox behind a Bot's mail address](hermes/mail-address.md) for the mail routes and [whether a tool can run](hermes/tool-check.md) for the tool routes.

## References

- The four references linked in the procedure, each read when its step applies; the [development Hermes reference](../../../../docs/reference/development-hermes.md) for setup commands.
- The installed Hermes docs, read only: `developer-guide/programmatic-integration.md`, `developer-guide/gateway-internals.md` (`hermes gateway attach`), `user-guide/bot-mode.md`, `user-guide/profiles.md`, `developer-guide/plugins/`.
- Memory follows [ADR-026](../decisions/026-memory-on-honcho.md): the `novogent-memory` provider in `hermes-plugin/memory/` forwards to the server, and `prompt.submit` carries the person as `turn_author`.
- Use [api](api.md) for the procedure that exposes a result, [security](security.md) when a ticket, secret or Bot output crosses a new boundary, and [operations](operations.md) for Hermes on a company machine.

## Failure handling

- `HermesNotFoundError` (no `hermes`, or no gateway client at the installed path): report the install state. Do not vendor the client or reimplement the protocol.
- Attach refused: read the verdict line and its exit state; do not loop. `--recover` is the client's own bounded path.
- A method refused or a result failing zod: the installed contract differs. Read the installed docs and source, adjust the schema to the served contract or declare the capability unsupported in the interface; never loosen a schema to make it pass.
- Outside the dedicated two-home check, `HERMES_HOME` unset or pointing outside `.dev/hermes`: stop before any turn, cron job, profile change or gateway start (AGENTS.md "Never develop against a Hermes that runs a real company").
- No Bot Chat after a create, or two sessions titled `Bot Chat`: report it. Archiving or deleting a session needs authorization naming it.
- The contract fails after a Hermes update: record the failing step and version and open the fix; do not work around it silently.

## Completion

`pnpm hermes:contract` passes against the development Hermes with the fake model at a named Hermes version: it lists the Bots, opens the Bot Chat, streams a reply and finds the same Bot Chat again. The owner's checks pass, every new method is served at that version and validated with zod, and the commit names the ladder rung. A method or event the contract does not exercise is a named gap.

## Decisions

- [ADR-006: Hermes first for capabilities](../decisions/006-hermes-first-for-capabilities.md), Accepted.
- [ADR-007: Only the server connects to Hermes, through the installed gateway client](../decisions/007-server-only-connection-through-the-installed-gateway-client.md), Accepted.
- [ADR-008: A Bot is a Hermes profile with one Bot Chat](../decisions/008-a-bot-is-a-profile-with-one-bot-chat.md), Accepted.
- [ADR-009: Development against the development Hermes and the fake model](../decisions/009-development-against-the-development-hermes.md), Accepted.
