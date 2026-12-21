---
schemaVersion: 1
status: in_progress
priority: normal
owner: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
dependsOn:
  - zm07g8nr
  - ob824j3r
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:38.853Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:33:51.974Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:30.748Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:59.915Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T13:24:50.767Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
---

# Back up and recover the whole company

## Objective

Let the owner recover a complete company or replace a failed machine without merging Bots, duplicating jobs, or restoring access that was revoked.

## Scope

Own `packages/installer/src/backup/`, `packages/api/src/backups/`, `routers/backups.ts`, chunked upload, the backup download route, CLI, Settings, and restore progress across restart. Use Hermes's own protected backup per home. Coordinate a consistent recovery point for company SQLite, bindings, workspace, per-home state, and managed memory. Record versions, inclusion, integrity, storage location, and missing parts in a manifest. Preserve key handling, schedules, retention, local copies, and supported remote destinations. Respect externally managed volumes and memory.

Quiesce writers or prove a consistent snapshot. Validate identity mapping, compatibility, available space, and every required part before replacement. Back up the current state before overwrite. Restore into isolated destinations, renew trust, reconcile active work, and resume scheduling only after validating ownership. Preserve unaffected homes during targeted recovery. Recover from interruption without mixing generations.

## Acceptance criteria

- [ ] A backup with an unavailable home never reports full coverage.
- [ ] A corrupt, mismatched, or incomplete set fails full restore before replacing live state.
- [ ] A restored company reopens the intended chats, files, goals, history, and memory with one owner per routine.
- [ ] A replacement machine cannot run alongside its predecessor under the same identity or revive a revoked credential.

## Verification

Run backup and restore on disposable protected fixtures only. Compare the manifest against actual restored contents using two homes with colliding IDs. Interrupt before and after the switch, verify rollback and restart, then recover one machine at a different address. Inspect job counts, client links, and revocation outcomes.

## Evidence

## Notes

Never combine independent live database files by copying over them. Keep backup secrets within the existing protected archive boundary and redact output. A scheduled backup test must not create real recurring work.
