# Novogent API contracts

## Scope

Use when adding, changing or reviewing a Novogent oRPC procedure, its zod input or output schema, an event-iterator stream, procedure authentication, error behavior, the typed client on web, native or desktop, shared client logic in packages/core that consumes the API, or the OpenAPI reference. Trace the procedure from the router through the server mount to every client. Hermes method calls and their parsing are [hermes](hermes.md), persisted tables are [data](data.md), and screen rendering is [web-ui](web-ui.md) or [mobile](mobile.md).

Inputs are the actor, the procedure and its router, the input and output contract, the authentication it needs, the owner it calls (Hermes through `packages/hermes`, Novogent records through `packages/db`) and every client that consumes it. Own the contract between the server and its clients and the shared client logic that depends on it ([ADR-010](../decisions/010-one-orpc-api-for-every-client.md)); keep Hermes calls, schema and identity policy with their owners.

## Procedure

1. Run `pnpm ctx unit @novogent/api` and read the [API architecture](api/architecture.md), the router in `packages/api/src/routers/`, its schemas in `packages/api/src/schemas/`, the server mount in `apps/server/src/index.ts` and the context in `apps/server/src/context.ts`. Find every consumer with `pnpm ctx consumers <Symbol>`: the web and native oRPC links, `packages/core`, and the API smoke script.
2. Choose the procedure builder from the actor; Bots call every procedure too, with the rights of the person who asked ([ADR-010](../decisions/010-one-orpc-api-for-every-client.md), the builders in the [API architecture](api/architecture.md)). `protectedProcedure` takes any person or Bot, and changes are recorded under `context.actor`; `personProcedure` takes what belongs to a person or removes what nobody can bring back; `superadminProcedure` an owner ([ADR-023](../decisions/023-invite-only-accounts-with-a-first-superadmin.md)); `signedInProcedure` refuses Bots; `publicProcedure` is only for health, `access.status`, `invitations.check` and, planned, device pairing ([ADR-013](../decisions/013-remote-access-through-the-apps.md)). Then classify the procedure in [policies.ts](../../../../packages/api/src/access/policies.ts), which does not compile without it: `bot` or `chat` when the input names the Bot, `filtered` when the stored records do and the handler reads `context.access` before it sorts, pages or counts ([ADR-029](../decisions/029-access-to-each-bot-per-person.md)).
3. Put schemas in `packages/api/src/schemas/<area>.ts`, importing only zod, because every client imports them. Bound every input (Bot ids through `botIdSchema`, string lengths, integer ranges with defaults) and declare `.output()` on every procedure. Map Hermes results to Novogent's own types in the router (`toBot`, `toChatEvent`) so Hermes field names never reach a client. Resolve each company Bot ID on the server and reject a foreign or retired binding before reaching a gateway.
4. For a live stream, return `eventIterator(schema)` from an async generator that subscribes before it yields, queues events, wakes on the abort signal and unsubscribes in `finally`. Filter to the chat the input names (the Bot Chat, or a `topic`). Clients load history after subscribing and again after a completed turn, as `useBotChat` does; keep that order when changing either side.
5. Throw `ORPCError` with a standard code, or declare a field-free code with `.errors()` (`INVITATION_USED`), for expected failures; `requireAuth` throws `UNAUTHORIZED`, `requireSuperadmin` `FORBIDDEN`. Never put a Hermes ticket, environment value, command output or stack into an error message. Clients map failures to translated text through `packages/i18n` and never parse messages.
6. Put logic shared by every client into `packages/core`, which takes the oRPC client as a parameter and imports no platform code (`core-platform-free`). Clients import only `AppRouterClient` types and client-safe schemas from `@novogent/api` (`client-bundle-purity`).
7. Carry the change through every consumer in the same change (AGENTS.md "One API for every client" and "No legacy before launch"): the router, the server mount if a new handler is needed, `packages/core`, the web and native screens, translations, and the desktop app.
8. Verify: `pnpm --filter @novogent/api check-types`, then each consumer's `check-types` (`web`, `native`, `@novogent/core`, `server`) `pnpm --filter @novogent/core test` and `pnpm --filter @novogent/api test`. For the path through a running server, run the `pnpm smoke` spec that reaches the procedure. Prove a success and the rejected case: an unauthenticated call refused, a member refused a superadmin procedure, an invalid input refused before the handler, a stream that ends when the client aborts.

## References

- Read the [API architecture](api/architecture.md) for the builders, context, server mount, clients, streams and known limits.
- Every procedure with its builder, input, output and owner, one file per group of routers: [Bots and their work](api/procedures-bots.md), [routines, looks and suggested routines](api/procedures-routines.md), [groups and shared conversations](api/procedures-groups.md), [the company and its tools](api/procedures-company.md), [a Bot's mail address](api/procedures-mail.md), [the notes of a call](api/procedures-meetings.md), [accounts, settings and the installation](api/procedures-installation.md). Read the one that holds the router you change, and update its row in the same commit.
- Use [hermes](hermes.md) for the Hermes call behind a procedure, [data](data.md) for tables and records, [security](security.md) for a new unauthenticated path or a trust boundary, and [web-ui](web-ui.md) or [mobile](mobile.md) for the screens.
- Read [how a template is written](../../../../templates/README.md) when the change touches `packages/api/src/templates/`, the plan procedures or a file under `templates/`.
- `/api-reference` on a development server shows the generated OpenAPI reference for the current router; an installed server answers only the calls below it.

## Failure handling

- If a client needs a Hermes field the schema hides, extend the Novogent schema and its mapping; do not pass the Hermes object through.
- If a procedure needs authority other than signed-in, a right on a Bot (ADR-029) or superadmin, stop that part: further roles do not exist yet, and adding them is an identity decision for [security](security.md) and the maintainer.
- If a stream leaks subscriptions (no `finally`, no abort wake-up), fix the generator before adding consumers.
- If a consumer on one platform cannot adopt the change, the change is incomplete; name the platform as a gap rather than shipping a split contract.
- If `ctx` reports no record for a symbol, read the source and report the gap; an empty result is not proof of non-use.

## Completion

The intended actor reaches the procedure through the real client, the rejected case cannot reach the handler, every consumer typechecks against the new contract, and the shared reducer tests pass. A changed schema names its `pnpm ctx consumers` enumeration. Runtime proof through the smoke script, or its absence, is stated explicitly.

## Decisions

- [ADR-010: One oRPC API for every client](../decisions/010-one-orpc-api-for-every-client.md), Accepted.
