# ADR-007: Only the server connects to Hermes, through the installed gateway client

> Status: Accepted
> Date: 2026-12-20
> Basis: The gateway and local files belong to the machine running that Hermes version. The company server must authenticate every installation independently.
> Evidence: Source review

## Context

Hermes's gateway protocol changes with Hermes releases, and each company runs the Hermes version it installed. Hermes ships its own Node client for the protocol in `apps/shared`. The gateway accepts a WebSocket only from loopback, authenticated by a single-use ticket that `hermes gateway attach --json` mints for the same OS user. Phones and browsers are elsewhere on the network and must never hold Hermes credentials.

## Decision

- Only server-side code talks to Hermes through `packages/hermes`. Clients receive Novogent data through the company API only. The installer and CLI use the same local package for maintenance.
- Keep one hub per enrolled home. Run attach, filesystem, CLI, plugin, and loopback HTTP operations beside the target Hermes. Use an installed Hermes capability where it meets the contract. For operations that must execute on a remote host, expose only typed, validated operations through the server component there. Never forward arbitrary commands, request paths, browser sessions, or gateway credentials.
- A signed-in owner pairs a host with a short-lived single-use grant. Bind the company and home to a verified installation and independent revocable credentials. Authenticate both endpoints over an encrypted channel. Verify the destination on connection and each result against the request, installation, and current connection. A label, URL, or copied installation ID alone proves nothing.
- Scope plugin calls to the authenticated root. On revocation close its streams, invalidate grants and reject late events. On rotation retire the previous credentials. Reject mismatched versions or identities before dispatch. Never share queues or cancellation across independent roots.
- `packages/hermes` loads Hermes's own gateway client from the installed Hermes at runtime (`apps/shared/src/node/gateway-client.ts`, compiled on load by tsx), and for a person's computer the request channel under it (`apps/shared/src/json-rpc-channel.ts`), so the protocol always matches the installed version. It is never copied, vendored or reimplemented.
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

The [company endpoint](../../../../apps/server/src/peer-socket.ts) accepts the companion connection. [Enrollment](../../../../packages/api/src/company/enrollment.ts) checks the grant or credential against the company and installation. Revocation retires the bindings and invalidates the channel. The local gateway client and its attach ticket stay on the execution host.

[install.ts](../../../../packages/hermes/src/install.ts) finds the installation and the client path; [gateway-module.ts](../../../../packages/hermes/src/gateway-module.ts) loads it and checks its shape; [connection.ts](../../../../packages/hermes/src/connection.ts) runs the attach through `execFile` and parses the grant with [schemas.ts](../../../../packages/hermes/src/schemas.ts), which keeps the ticket only inside `protocols`. The `hermes-server-only` validator guards the import boundary. The commit that added the package reports a contract pass against Hermes 0.23.4; that run was not repeated in this review. `hermesProcessEnv` filters the child environment. The [connection architecture](../references/hermes/architecture.md) records the remaining gap in checking `code_sha` after an update.

## Verification

Trace two simultaneous calls through distinct gateways. Refuse a reply from the wrong home, expired pairing, and a revoked channel. A failed host must leave another host responsive and its tickets private.

`pnpm hermes:contract` passes with the fake model running. An import of `@novogent/hermes` from a client fails `pnpm validate`. A log of a full contract run contains no ticket or subprotocol list. A result that does not match its schema raises an error instead of reaching a client.

## Revisit conditions

Revisit if Hermes moves or renames its Node client, publishes it as a versioned package, or offers a connection that does not need the CLI attach step for Node clients.
