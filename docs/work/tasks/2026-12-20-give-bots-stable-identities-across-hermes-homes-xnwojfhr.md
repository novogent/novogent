---
schemaVersion: 1
status: ready
priority: normal
owner: null
dependsOn:
  - a56lgh9b
  - j9gestr7
plan: d2ggkyjt
reason: null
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
---

# Give Bots stable identities across Hermes homes

## Objective

Keep every company reference attached to the intended Bot when two homes use the same local name. Exercise the new contract first through a normal single-home installation.

## Scope

Own the installation registry and Bot binding in `packages/db/src/schema/`, relations, `packages/api/src/bot-record.ts`, schemas, and the server resolver. Use opaque, stable company IDs. Enforce uniqueness of each active installation and profile binding. Track the host's verified identity independently of its address. Confirm profile continuity before retaining an ID after a rename. Retire a deleted binding. Never give its records to a new profile with the same name.

Replace the public profile-name contract in one change across routers, Bot tools, audit actors, member keys, JSON payloads, database references, memory keys, templates, events, jobs, links, avatars, routes, caches, and all existing clients. Keep the raw name validated where Hermes expects it. Qualify sessions, topics, groups, cards, routines, files, and requests by their owner. Separate absent, unreachable, and removed. Regenerate affected artifacts through their owners.

## Acceptance criteria

- [ ] A single-home setup opens the same Bot Chat across restarts without a second identity path.
- [ ] Two same-named profiles can be discovered concurrently with distinct stable IDs and no duplicate bindings.
- [ ] An old link or action cannot reach a newly created namesake.
- [ ] Every consumer accepts the new ID and rejects an unknown or mismatched binding before a side effect.

## Verification

Use `pnpm ctx table` for each affected table and trace all consumers. Generate migrations with `pnpm db:generate` and run `pnpm db:check`. Test a fresh disposable database, concurrent discovery, a restart, deletion and reuse, and the one-home UI journey. Check every importing package, including native shared types.

## Evidence

## Notes

Follow AGENTS.md "No legacy before launch". No hand-written backfill, dual read, or fallback to a bare name. Reject incompatible nonempty stores or archives before mutation and preserve a restorable copy. Any change to that compatibility decision needs its own authority.
