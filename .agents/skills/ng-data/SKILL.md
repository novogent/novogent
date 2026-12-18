---
name: ng-data
description: "Use when changing or reviewing Novogent's own SQLite data: Drizzle tables and relations in packages/db, migrations, the better-auth tables, the database connection, or the design of company-layer records (Bot records, decisions, goals, organization, budget rules, devices, notification records, the audit log) with their audit and undo. Data Hermes keeps (sessions, memory, Kanban, cron, profiles) stays in Hermes through ng-hermes; procedure contracts are ng-api; sign-in policy is ng-security."
---

# Novogent data

## Scope

Inputs are the fact to store, its owner and actor, the records that must change together, the readers and writers, and the existing rows. Own the meaning of Novogent's SQLite schema, its relations and migrations, and the audit and undo shape of company-layer records ([ADR-011](decisions/011-sqlite-through-libsql-and-drizzle.md)). The database is local to the company's machine ([ADR-005](../ng-architecture/decisions/005-self-hosted-installation-per-company.md)).

## Procedure

1. Decide whether Novogent should store the fact at all. Hermes owns sessions, memory, Kanban, cron and profiles, the working folder owns the company's files, and Novogent's database holds only what plan section 6.6 lists. Do not copy Hermes data into SQLite as a second source; read it through [ng-hermes](../ng-hermes/SKILL.md).
2. Run `pnpm ctx table <name>` for an existing table's columns, indexes, relations and writers, and `pnpm ctx recall packages/db` for recorded traps. Read the [data architecture](references/architecture.md), `packages/db/src/schema/`, `relations.ts` and the callers.
3. Write a new table in `packages/db/src/schema/<area>.ts`, export it from `schema/index.ts`, and declare its relations with `defineRelationsPart` merged in `relations.ts`. Follow the existing column conventions: text primary keys, `integer(..., { mode: "timestamp_ms" })` with an SQL default for times, `integer(..., { mode: "boolean" })` for flags, an index on every foreign key that is queried. Store a Bot by its profile name, never by a Hermes session id ([ADR-008](../ng-hermes/decisions/008-a-bot-is-a-profile-with-one-bot-chat.md)).
4. Change better-auth tables only through `pnpm auth:generate` after changing its plugins, then review the generated `schema/auth.ts` (AGENTS.md "Generate through the owning tool").
5. Give every company-layer write an audit record and an undo path ([ADR-004](../ng-architecture/decisions/004-minimum-verification-with-audit-and-undo.md)): the actor (person, Bot profile or system), what changed, enough of the previous state to reverse it, and the time. An undo is itself a recorded write. Keep the record and the change in one transaction.
6. Apply the schema to the development database only: `pnpm db:push` (an interactive Turborepo task; in a non-interactive shell run `pnpm exec drizzle-kit push` inside `packages/db`). Generate the change's migration with `pnpm db:generate`, review its SQL and commit it with the schema: an installed server applies `src/migrations` at start, and `pnpm db:check` refuses a schema the committed migrations do not reach. Before launch write no hand-made data migration or backfill (AGENTS.md "No legacy before launch").
7. Verify through a real caller: `pnpm --filter @novogent/db check-types` and the consumers' checks (`@novogent/auth`, `@novogent/api`, `server`), a write and read through the procedure that uses the table (package tests take a fresh database from `createTestDatabase` in `@novogent/db/testing`), and the failure that would break the invariant: a missing reference, a duplicate, a concurrent first write, an undo of an undo.

## References

- Read the [data architecture](references/architecture.md) for the connection, tables, migrations, consumers, known limits and the planned company-layer records.
- Use [ng-api](../ng-api/SKILL.md) for the procedures that read and write the tables, [ng-security](../ng-security/SKILL.md) for credentials, device keys and push tokens, and [ng-architecture](../ng-architecture/SKILL.md) when it is unsettled whether Novogent, Hermes or the planned plugin owns a record.

## Failure handling

- If `drizzle-kit push` asks to drop or truncate data, stop and report the prompt; accept data loss only on the disposable development database.
- If `DATABASE_URL` points anywhere but the development database, stop before any write.
- If a fact already exists in Hermes, read it from there; a second copy needs a decision that names which one wins.
- If an audit record or undo cannot be written in the same transaction as the change, the write is incomplete; do not ship the change without it.
- If `ctx` reports no record for a table, read the schema source and report the gap; an empty result is not proof the table is unused.

## Completion

The schema, relations, migrations (when generated) and every caller agree on identity, actor, time and undo. The change is applied to the development database, typechecks pass for the package and its consumers, and a real caller proves the write, the read and the relevant failure. Applied migrations and readback are reported separately from static checks.

## Decisions

- [ADR-011: SQLite through libSQL and Drizzle](decisions/011-sqlite-through-libsql-and-drizzle.md), Accepted.
