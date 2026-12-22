# ADR-011: SQLite through libSQL and Drizzle

> Status: Accepted
> Date: 2026-12-20
> Basis: The server stack (Hono on Node, oRPC, better-auth, Drizzle on SQLite).
> Evidence: Source review

## Context

One Novogent server can run several workspaces on the same computer ([ADR-005](005-self-hosted-installation-per-company.md)). The server needs a small relational store for identity, Novogent's company-layer records and the audit log, with no separate database service to install, back up or upgrade.

## Decision

- The company owns installation IDs, active profile bindings, and their history. Constrain active pairs and the single main Bot in the database. Retire a binding without reassigning historical references. Store only routing and reconciliation metadata for Hermes resources. Do not mount SQLite across machines.

- Each workspace has a separate SQLite file and a dedicated libSQL client and Drizzle instance in `packages/db`. Never attach a second workspace to a connection. Adopting an installation registers the existing file in place, without rewriting rows or changing IDs. The server applies the same generated migrations to each database before serving its workspace.
- The schema is TypeScript in `packages/db/src/schema/`; relations are declared with Drizzle's relations API; migrations are generated into `packages/db/src/migrations/` by drizzle-kit.
- better-auth stores its tables in the same database through its Drizzle adapter, and its schema file is generated, never edited.
- Data that Hermes owns is not stored here.
- The server owns the live database. While the server is stopped, the installer may open the original read-only and transfer a verified single-home installation into a fresh database built from the committed migrations. Keep the original with its version. Refuse uncertain ownership and prevent a code-only rollback across this boundary. The phone keeps only its chat list and session key ([ADR-019](019-phone-keeps-only-the-chat-list.md)).

## Alternatives and consequences

| Option                                    | Benefit                                                        | Cost or reason not selected                                                  |
| ----------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| SQLite with libSQL and Drizzle (selected) | A file, no service; typed schema and queries; one backup file. | One writer process; concurrent-write design is the server's job.             |
| PostgreSQL                                | Concurrency and extensions.                                    | A service to install and maintain on every company machine.                  |
| Store records in Hermes or files          | Nothing new to run.                                            | No relational queries, transactions or audit history for Novogent's records. |

## Implementation and evidence

The [installation schema](../../../../packages/db/src/schema/installations.ts) records installations, credentials as digests, trust events and Bot binding intervals. The company stores Bot IDs. A profile name identifies a profile only within its home.

[packages/db/src/index.ts](../../../../packages/db/src/index.ts) creates the client; [drizzle.config.ts](../../../../packages/db/drizzle.config.ts) configures generation; [schema/auth.ts](../../../../packages/db/src/schema/auth.ts) holds the generated better-auth tables. The [data architecture](../references/data/architecture.md) describes the schema and the [single-home transfer](../../../../packages/installer/src/single-home/transfer.ts). The installer checks the migration journal and the original home, verifies the Bot bindings and every copied row, and moves the workspace folders with the database switch.

## Verification

Race two discoveries of one profile, then discover its namesake on another home. Reopening the database must preserve two distinct Bots. A stale ID must never reach a recreated profile. Exercise the update with the shipped single-home journal and show that a renamed profile, conflicting history or changed journal leaves the earlier company and its Hermes intact, and that a deleted profile's records stay with a retired Bot.

A schema change typechecks in `@novogent/db` and its consumers and is applied with drizzle-kit to the development database only; a generated migration's SQL is reviewed. Sign-up and sign-in through the server prove the better-auth tables.

## Revisit conditions

Revisit if measured write contention or multi-process access on one installation exceeds what one SQLite file supports, or if the planned hosted edition is adopted.
