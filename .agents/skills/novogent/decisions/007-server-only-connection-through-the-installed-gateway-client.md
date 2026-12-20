# ADR-007: Only the server connects to Hermes, through the installed gateway client

> Status: Accepted
> Date: 2026-11-28
> Basis: Product plan section 13, S13 result of 2026-11-28; sections 6, 6.2 and 10 (Hermes update).
> Evidence: Source review

## Context

Hermes's gateway protocol changes with Hermes releases, and each company runs the Hermes version it installed. Hermes ships its own Node client for the protocol in `apps/shared`. The gateway accepts a WebSocket only from loopback, authenticated by a single-use ticket that `hermes gateway attach --json` mints for the same OS user. Phones and browsers are elsewhere on the network and must never hold Hermes credentials.

## Decision

- Only the Novogent server talks to Hermes, through `packages/hermes`. Clients talk only to the Novogent API and receive Novogent's own event model. The package is imported only by `apps/server` and `packages/api`.
- `packages/hermes` loads Hermes's own gateway client from the installed Hermes at runtime (`apps/shared/src/node/gateway-client.ts`, compiled on load by tsx), so the protocol always matches the installed version. It is never copied, vendored or reimplemented.
- For each Bot the server runs `hermes -p <bot> gateway attach --json` (`--start` first, `--recover` when the client asks) and hands the grant to Hermes's client. The ticket is single-use authority: never logged, printed, persisted, returned or put into an error.
- Before a gateway method is called, it is confirmed as served on the shared gateway at the installed version, and every result is validated with zod.
- `pnpm hermes:contract` runs after every Hermes update and every change to `packages/hermes`, against the development Hermes.
- If Hermes or its client is missing, the server reports Hermes as unreachable; it does not fall back to another protocol.

## Alternatives and consequences

| Option                                          | Benefit                                                        | Cost or reason not selected                                                |
| ----------------------------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Load the installed client at runtime (selected) | Protocol matches every installed version; no copy to maintain. | Depends on the client's path and constructor shape; needs tsx at runtime.  |
| Copy the client into Novogent                   | Simple bundling.                                               | Copied code drifts from the installed Hermes and carries a license notice. |
| Write a Novogent client for the protocol        | Full control.                                                  | Reimplements Hermes; breaks on every protocol change.                      |
| Clients connect to Hermes directly              | No server hop.                                                 | Hermes is loopback-only; tickets and keys would reach phones.              |

## Implementation and evidence

[install.ts](../../../../packages/hermes/src/install.ts) finds the installation and the client path; [gateway-module.ts](../../../../packages/hermes/src/gateway-module.ts) loads it and checks its shape; [connection.ts](../../../../packages/hermes/src/connection.ts) runs the attach through `execFile` and parses the grant with [schemas.ts](../../../../packages/hermes/src/schemas.ts), which keeps the ticket only inside `protocols`. The `hermes-server-only` validator guards the import boundary. The commit that added the package reports a contract pass against Hermes 0.23.4; that run was not repeated in this review. Known gaps are listed in the [connection architecture](../references/hermes/architecture.md): the gateway's `code_sha` is not compared after an update, and child `hermes` processes inherit the server's whole environment.

## Verification

`pnpm hermes:contract` passes with the fake model running. An import of `@novogent/hermes` from a client fails `pnpm validate`. A log of a full contract run contains no ticket or subprotocol list. A result that does not match its schema raises an error instead of reaching a client.

## Revisit conditions

Revisit if Hermes moves or renames its Node client, publishes it as a versioned package, or offers a connection that does not need the CLI attach step for Node clients.
