---
schemaVersion: 1
status: blocked
priority: normal
owner: null
dependsOn:
  - a56lgh9b
  - j9gestr7
plan: d2ggkyjt
reason: The watched server uses a database with unbound Bot references. The public ID switch needs an approved isolated worktree or a coordinated server switch to a fresh store.
history:
  - at: 2026-12-20T23:26:35.027Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:28:39.870Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:55.452Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T00:12:38.680Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T00:27:32.872Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T01:28:29.808Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T01:39:47.589Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T01:39:54.761Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: blocked
    reason: The watched server uses a database with unbound Bot references. The public ID switch needs an approved isolated worktree or a coordinated server switch to a fresh store.
---

# Give Bots stable identities across Hermes homes

## Objective

Keep every company reference attached to the intended Bot when two homes use the same local name. Exercise the new contract first through a normal single-home installation.

## Scope

Own the installation registry and Bot binding in `packages/db/src/schema/`, relations, `packages/api/src/bot-record.ts`, schemas, and the server resolver. Use opaque, stable company IDs. Enforce uniqueness of each active installation and profile binding. Track the host's verified identity independently of its address. Confirm profile continuity before retaining an ID after a rename. Retire a deleted binding. Never give its records to a new profile with the same name.

Replace the public profile-name contract in one change across routers, Bot tools, audit actors, member keys, JSON payloads, database references, memory keys, templates, events, jobs, links, avatars, routes, caches, and all existing clients. Keep the raw name validated where Hermes expects it. Qualify sessions, topics, groups, cards, routines, files, and requests by their owner. Separate absent, unreachable, and removed. Regenerate affected artifacts through their owners.

## Acceptance criteria

- [ ] A single-home setup opens the same Bot Chat across restarts without a second identity path.
- [x] Two same-named profiles can be discovered concurrently with distinct stable IDs and no duplicate bindings.
- [ ] An old link or action cannot reach a newly created namesake.
- [ ] Every consumer accepts the new ID and rejects an unknown or mismatched binding before a side effect.

## Verification

Use `pnpm ctx table` for each affected table and trace all consumers. Generate migrations with `pnpm db:generate` and run `pnpm db:check`. Test a fresh disposable database, concurrent discovery, a restart, deletion and reuse, and the one-home UI journey. Check every importing package, including native shared types.

## Evidence

- 7a7f790 added discovery and binding history. Three database tests and `pnpm db:check` passed for the generated migration. Six directory tests cover concurrent discovery, refusal of unbound records, restart, rename, name reuse, revocation and rejection of a late result. The gateway omitted `previous_names` in a live response. The directory preserves an ID across a move only with both the history and the directory proof.
- 047f419 checks the exact binding again on return. 67c2146 retires stale connections. 524be14 checks directory identity before and after a gateway attach. Six focused Hermes tests passed, including a replacement before the next discovery. `pnpm hermes:contract` and `pnpm hermes:contract:multi` passed on local Hermes 1.0.7 with the fake model. Two namesakes opened distinct Bot Chats, both IDs and sessions survived closing and reopening the database and hubs, and the wrong home was refused.
- The migration and archive checks reject pre-registry stores and earlier archives. The restore tests preserve the original on refusal and remove temporary decrypted files. The reviewed archive changes landed in 9067daa alongside concurrent work. First registration also checks existing references when the empty tables already exist (e28c1de).
- Technical profile names now have their own field. 6e9adc6 requires one main Bot and f4494e1 separates creation inputs from company IDs. The API, server, core, Hermes, web, native and desktop type checks passed in the shared checkout. The plugin doctor and 162 Python tests passed. Isolated browser checks covered the group picker, model choices, log filters, task assignment, memory model selection, creation from a template and chat, editing, export, import, deletion and both rail layouts (d6288c1). The browser still used profile names as public IDs.

## Notes

Follow AGENTS.md "No legacy before launch". No hand-written backfill, dual read, or fallback to a bare name. Reject incompatible nonempty stores or archives before mutation and preserve a restorable copy. Any change to that compatibility decision needs its own authority.

The single-home contract collided with evaluation cleanup twice. af64c7d put the Hermes contracts behind the existing smoke lock. The public API still uses profile names as Bot IDs. Switch the server resolver, Bot tools, persistent and serialized keys, links, clients and fixtures together. Enforce the unbound-reference check at startup, archive creation and restore as part of that same switch. Otherwise a single-home server could reject the records it still writes.

The development server watches this checkout. A read-only check of its open `local.db` found unbound Bot references and empty installation and binding tables. Enabling the new identity check here would deny that company Hermes access. Preserve the store. Resume in an approved isolated worktree with a fresh disposable database, or after an authorized switch of the watched service to a fresh store. No switch, data conversion or worktree creation was authorized.

Read the plan and task again with `pnpm work show --id d2ggkyjt --json` and `pnpm work show --id xnwojfhr --json`. Resume the plan before the task. Reconcile concurrent changes, including the shared `keys` import in `packages/hermes/scripts/contract.ts`. Start at `apps/server/src/services.ts`, `packages/api/src/bot-record.ts` and `packages/api/src/schemas/bots.ts`. Prove a one-home restart and a stale link through the real API and UI before starting 9vwa5slu.
