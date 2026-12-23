# ADR-010: One oRPC API for every client

> Status: Accepted
> Date: 2026-12-20
> Basis: The server stack (Hono on Node, oRPC, better-auth, Drizzle on SQLite); Bots can change every setting; shared client logic lives in `packages/core`, and every endpoint is tested and schema-validated. A Bot acts with the rights of the person whose message started its turn.
> Evidence: Source review

## Context

Novogent has web, iOS, iPadOS, Android and desktop clients, and a feature is done only when it works on all of them. If clients called different endpoints or reimplemented chat state per platform, the platforms would drift apart. Hermes is reachable only from the server ([ADR-007](007-server-only-connection-through-the-installed-gateway-client.md)).

## Decision

- Resolve every target from a verified company binding. A request to change machine trust requires both a signed-in person and owner status. A Bot acting for an owner cannot pair or revoke a host. Combined reads identify missing sources. Targeted requests refuse stale or incompatible bindings without redirecting work.

- The Novogent server is Hono on Node. Every endpoint it offers to clients is an oRPC procedure defined in `packages/api`; web, native and desktop use the same router type through `AppRouterClient`.
- Every input and output is validated with zod at the procedure boundary. Schemas live in `packages/api/src/schemas/` and import only zod, so clients can share them.
- Live data reaches clients as oRPC event-iterator streams of Novogent's own event model, not Hermes events.
- The OpenAPI document and reference page are generated from the same router; Novogent writes no parallel API description.
- Client logic shared across platforms (chat state, Bot state, list caching, notification rules, formatting) lives in `packages/core`, which receives the transport as a parameter and imports no platform code.
- Authentication runs before protected procedures; unauthenticated procedures are limited to health and, when built, sign-in and pairing.
- The shared base decides who may call a procedure and on which Bot, from one table typed to the router, before the input is validated ([ADR-029](029-access-to-each-bot-per-person.md)). The builders below add who may ask at all.
- Bots call the same procedures. Novogent's Hermes plugin offers `find_novogent_action` and `run_novogent_action`, which reach the server through the plugin's channel ([ADR-024](024-company-layer-on-hermes.md)); the server runs the procedure with a context naming the Bot and the person whose message started its turn, read from the submission Hermes names as the start of the running turn, when that is also the newest visible message row. The builder a procedure starts from says who may ask for it: `protectedProcedure` any person or Bot, `personProcedure` a person or a Bot that person asked (what belongs to them, is done in their name, or removes what nobody can bring back: a Bot with its chat and memory, all a Bot remembers, a group, a saved login or key), `superadminProcedure` the owner or a Bot the owner asked, and `signedInProcedure` only a person signed in on their own device (writing in their name, a device, a live stream). A routine or a card runs `protectedProcedure` only, with the rights of the person it acts for, and a turn nobody stands behind only reads ([ADR-029](029-access-to-each-bot-per-person.md)). A change is recorded under the Bot. A procedure that takes a file, and a stream that never ends, are named to the Bot as unavailable.

## Alternatives and consequences

For Bots: one tool per setting would duplicate every procedure's contract in the plugin and fall behind each new screen, and the `novogent` command in a Bot's terminal is not reachable from a terminal Hermes runs in a container or on another machine, so both tools forward to the procedures themselves. Giving every Bot the owner's rights would let any member change the owner's settings by asking a Bot.

| Option                              | Benefit                                                     | Cost or reason not selected                             |
| ----------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------- |
| One oRPC router and core (selected) | End-to-end types on every client; one place for chat logic. | All clients share one release of the contract.          |
| REST endpoints with a written spec  | Language-neutral.                                           | Types and spec drift; a second description to maintain. |
| Per-platform backends or logic      | Platform freedom.                                           | Behavior differs per platform; triple the work.         |

## Implementation and evidence

[Context](../../../../packages/api/src/context.ts) carries the company resolver. [Directory reads](../../../../packages/api/src/company/installations.ts) distinguish unavailable installations from empty ones. [Usage](../../../../packages/api/src/company/usage.ts) identifies missing Bots alongside measured totals.

[packages/api](../../../../packages/api/src/routers/index.ts) holds the router, [apps/server](../../../../apps/server/src/application.ts) mounts it at `/rpc` and `/api-reference`, and the [web](../../../../apps/web/src/utils/orpc.ts) and [native](../../../../apps/native/lib/server.ts) clients use `AppRouterClient`. [packages/core](../../../../packages/core/src/react/use-bot-chat.ts) holds `useBotChat` and the tested reducer; the web chat uses it, the native app does not yet. The desktop app shows the web app and uses its client. The `core-platform-free` and `client-bundle-purity` validators guard the import rules.

Bots' calls: [bot-calls.ts](../../../../packages/api/src/bot-calls.ts) holds the catalog and runs each action. [turn.ts](../../../../packages/api/src/company/turn.ts) verifies the running submission before and after reading the chat. [remote.ts](../../../../packages/api/src/company/remote.ts) also checks that the company issued that submission for the current Bot binding and chat on this connection. [bot-action-lines.ts](../../../../packages/api/src/bot-action-lines.ts) says what each action does and [bot-action-search.ts](../../../../packages/api/src/bot-action-search.ts) ranks them for a Bot's words; [channel.ts](../../../../packages/api/src/company/channel.ts) routes the two tools; [api.py](../../../../hermes-plugin/api.py) is the plugin's side. Evidence on the development Hermes 0.23.6 with the fake model: the bot-actions smoke spec (the owner's request in a Bot Chat changes the company's colour, a goal the Bot saves shows under the Bot in the change log, and a member's request for the colour is refused with the reason), [bot-calls.test.ts](../../../../packages/api/src/bot-calls.test.ts) for each builder's refusal, the change recorded under the Bot, a bad input named by its field and the turn's author, and `pnpm hermes:plugin`.

## Verification

Try an owner's sign-in, a member, and an owner's Bot against enrollment. Verify a stale target cannot change a healthy machine.

Each changed procedure typechecks in `@novogent/api` and in every consumer; `pnpm --filter @novogent/core test` passes; the smoke script proves list, history, send and the stream through a running server on the development Hermes. A client import of a server-only module fails `pnpm validate`.

## Revisit conditions

Revisit if a client platform cannot use the oRPC client (for example a Swift extension that needs plain HTTP), which would add a generated client from the OpenAPI document rather than a second API.

Revisit the turn's person when Hermes hands a plugin tool the author of the turn it runs in; read it from Hermes then, instead of from the session's rows.
