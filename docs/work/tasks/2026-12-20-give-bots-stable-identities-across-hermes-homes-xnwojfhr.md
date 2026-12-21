---
schemaVersion: 1
status: done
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
  - at: 2026-12-21T01:43:50.009Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: blocked
    to: ready
    reason: Authorized to preserve the existing database and use a fresh development store in this checkout.
  - at: 2026-12-21T01:43:50.269Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T02:19:51.644Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T02:31:31.022Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T02:40:44.869Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T02:40:45.242Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T02:40:45.578Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Give Bots stable identities across Hermes homes

## Objective

Keep every company reference attached to the intended Bot when two homes use the same local name. Exercise the new contract first through a normal single-home installation.

## Scope

Own the installation registry and Bot binding in `packages/db/src/schema/`, relations, `packages/api/src/bot-record.ts`, schemas, and the server resolver. Use opaque, stable company IDs. Enforce uniqueness of each active installation and profile binding. Track the host's verified identity independently of its address. Confirm profile continuity before retaining an ID after a rename. Retire a deleted binding. Never give its records to a new profile with the same name.

Replace the public profile-name contract in one change across routers, Bot tools, audit actors, member keys, JSON payloads, database references, memory keys, templates, events, jobs, links, avatars, routes, caches, and all existing clients. Keep the raw name validated where Hermes expects it. Qualify sessions, topics, groups, cards, routines, files, and requests by their owner. Separate absent, unreachable, and removed. Regenerate affected artifacts through their owners.

## Acceptance criteria

- [x] A single-home setup opens the same Bot Chat across restarts without a second identity path.
- [x] Two same-named profiles can be discovered concurrently with distinct stable IDs and no duplicate bindings.
- [x] An old link or action cannot reach a newly created namesake.
- [x] Every consumer accepts the new ID and rejects an unknown or mismatched binding before a side effect.

## Verification

Use `pnpm ctx table` for each affected table and trace all consumers. Generate migrations with `pnpm db:generate` and run `pnpm db:check`. Test a fresh disposable database, concurrent discovery, a restart, deletion and reuse, and the one-home UI journey. Check every importing package, including native shared types.

## Evidence

- The isolated browser run passed all five journeys. The owner signed up, created, edited, exported, imported and deleted a Bot, reused its technical name, made a Bot by chat and opened a roster chat from the keyboard. The old link rendered the missing Bot state. An instruction write through the old ID returned 410 and the replacement kept its own instructions. Both the board and the plugin check were reached through the API.
- f22c5c6 retires pending channel setups and follows the requested Bot. Three Hermes messaging tests and 32 action and messaging tests passed. 3da75dd rejects plugin reads that outlive a binding (nine discovery and plugin tests). The original import journey exposed separate storage errors on the new Bot. 9eb0a5c excludes the source session store. Its archive test and Hermes, e2e and i18n type checks passed. The expanded browser assertions for the copy are separate from the verified name-reuse journey.
- Consumer coverage combines the entry-point audit, strict schemas, compilation of importing packages, router tests and the focused browser paths above. The live checks used the isolated development homes and a fake model. They do not establish remote or native runtime parity.

- The company API read the original roster and reopened the same Bot Chat after closing and reopening both the clients and the test store. The second Hermes had an identically named Bot with its own stable ID and chat. An unknown ID, bare name and wrong home were refused. Both `pnpm hermes:contract:multi` and `pnpm hermes:contract` passed against 1.0.7 with the fake model after f7ce72e.
- 9da5151 preserves the final saved Bot after oRPC's empty end event. Both void and explicit return values passed through the installed 1.16.6 handler and test client. ef44a9e and a4f7709 cover memory writes and notification preferences. The 12 knowledge tests and two notification tests passed.
- 366ad62 refuses a partial roster when a previously bound profile remains on disk and respects completed Hermes deletions during the gateway rescan. Five discovery tests and seven binding tests passed. API, Hermes and e2e type checks passed.

- b9ac591 rejects unbound records at startup and on backup and restore. The database and installer checks passed (14 tests). The original development database now lives at `.dev/multi-hermes/pre-company-ids.db`. Drizzle created a fresh `local.db` in the same checkout. SQLite reported integrity OK and `pnpm db:check` confirmed migration parity.
- f7ce72e switched the API, callers, clients and development fixtures to company Bot IDs. becefc0 keeps unchanged discovery read-only. The API (492), core (437), Hermes (91), memory (16) and plugin (162) tests passed. Web, native, desktop, e2e, API, core and server type checks passed. The first browser run verified owner signup and making a Bot from a template, then failed on import cleanup and starting a Bot from chat. Both test profiles were removed after matching their directory proofs.

- 7a7f790 added discovery and binding history. Three database tests and `pnpm db:check` passed for the generated migration. Six directory tests cover concurrent discovery, refusal of unbound records, restart, rename, name reuse, revocation and rejection of a late result. The gateway omitted `previous_names` in a live response. The directory preserves an ID across a move only with both the history and the directory proof.
- 047f419 checks the exact binding again on return. 67c2146 retires stale connections. 524be14 checks directory identity before and after a gateway attach. Six focused Hermes tests passed, including a replacement before the next discovery. `pnpm hermes:contract` and `pnpm hermes:contract:multi` passed on local Hermes 1.0.7 with the fake model. Two namesakes opened distinct Bot Chats, both IDs and sessions survived closing and reopening the database and hubs, and the wrong home was refused.
- The migration and archive checks reject pre-registry stores and earlier archives. The restore tests preserve the original on refusal and remove temporary decrypted files. The reviewed archive changes landed in 9067daa alongside concurrent work. First registration also checks existing references when the empty tables already exist (e28c1de).
- Technical profile names now have their own field. 6e9adc6 requires one main Bot and f4494e1 separates creation inputs from company IDs. The API, server, core, Hermes, web, native and desktop type checks passed in the shared checkout. The plugin doctor and 162 Python tests passed. Isolated browser checks covered the group picker, model choices, log filters, task assignment, memory model selection, creation from a template and chat, editing, export, import, deletion and both rail layouts (d6288c1). The browser still used profile names as public IDs.

## Notes

Follow AGENTS.md "No legacy before launch". No hand-written backfill, dual read, or fallback to a bare name. Reject incompatible nonempty stores or archives before mutation and preserve a restorable copy. Any change to that compatibility decision needs its own authority.

Keep this checkout and the original database intact. Use the fresh development store and the two isolated test homes. The Hermes contracts share the smoke lock. The binding tests cover the company resolver. Full per-feature runtime coverage on multiple hosts belongs to the downstream tasks. The shared import of `keys` in `packages/hermes/scripts/contract.ts` belongs to separate work.
