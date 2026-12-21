---
schemaVersion: 1
status: done
priority: normal
owner: null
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
  - at: 2026-12-21T13:58:54.769Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T13:58:55.008Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Back up and recover the whole company

## Objective

Let the owner recover a complete company or replace a failed machine without merging Bots, duplicating jobs, or restoring access that was revoked.

## Scope

Own `packages/installer/src/backup/`, `packages/api/src/backups/`, `routers/backups.ts`, chunked upload, the backup download route, CLI, Settings, and restore progress across restart. Use Hermes's own protected backup per home. Coordinate a consistent recovery point for company SQLite, bindings, workspace, per-home state, and managed memory. Record versions, inclusion, integrity, storage location, and missing parts in a manifest. Preserve key handling, schedules, retention, local copies, and supported remote destinations. Respect externally managed volumes and memory.

Quiesce writers or prove a consistent snapshot. Validate identity mapping, compatibility, available space, and every required part before replacement. Back up the current state before overwrite. Restore into isolated destinations, renew trust, reconcile active work, and resume scheduling only after validating ownership. Preserve unaffected homes during targeted recovery. Recover from interruption without mixing generations.

## Acceptance criteria

- [x] A backup with an unavailable home never reports full coverage.
- [x] A corrupt, mismatched, or incomplete set fails full restore before replacing live state.
- [x] A restored company reopens the intended chats, files, goals, history, and memory with one owner per routine.
- [x] A replacement machine cannot run alongside its predecessor under the same identity or revive a revoked credential.

## Verification

Run backup and restore on disposable protected fixtures only. Compare the manifest against actual restored contents using two homes with colliding IDs. Interrupt before and after the switch, verify rollback and restart, then recover one machine at a different address. Inspect job counts, client links, and revocation outcomes.

## Evidence

- f4173844 uses the installed Hermes backup and import commands and SQLite online backup. A disposable two-home company with duplicate profile, session and job names survived an interrupted switch, a clean restore and replacement at another address. Compared the company and Bot IDs, per-home files and memory, single job contents, changed proofs and paused credentials. A missing home, altered ciphertext, wrong company, stale access or an occupied destination failed closed. The same round trip passed with the installed Hermes entry point in isolated temporary homes.
- Installer checks passed 43 tests including a real SQLite WAL, rollback after process exit, the CLI request, retention, protected keys, service doubles and managed memory failure injection. API checks passed 35 tests including replacement enrollment, revoked grants and transfer acknowledgements. Four server socket tests and six browser checks passed. Type checks passed for installer, command, API, server, web, desktop, translations and smoke. Both Hermes contracts passed on 1.0.7 with plugin 0.1.0.
- A local TLS run accepted an encrypted archive over the admitted connection, opened it with a disposable recovery key, matched the exact workspace and profiles and confirmed a stable checkpoint. Reconnection and policy acknowledgement succeeded. Managed Honcho switch tests used disposable Compose doubles. S3 used a local HTTP stand-in. No production recovery, provider delivery or second physical machine was involved.

## Notes

Never combine independent live database files by copying over them. Keep backup secrets within the existing protected archive boundary and redact output. A scheduled backup test must not create real recurring work.

An incomplete archive can supply a verified replacement part, but never a full restore. A complete company restore closes sessions and peer grants. Pair each companion again with an owner rotation before scheduling work there. A running server is required for a complete command-line undo point when the company includes companions. External memory and platform volumes stay with their operator.
