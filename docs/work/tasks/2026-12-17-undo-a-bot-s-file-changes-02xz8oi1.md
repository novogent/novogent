---
schemaVersion: 1
status: done
priority: high
owner: null
dependsOn: []
plan: 3hkwmryl
reason: null
history:
  - at: 2026-12-17T07:47:11.996Z
    actor: claude-code-26bc0508
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-17T07:47:19.340Z
    actor: claude-code-26bc0508
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-17T07:47:19.554Z
    actor: claude-code-26bc0508
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-17T08:21:40.872Z
    actor: claude-code-26bc0508
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T09:57:37.809Z
    actor: claude-code-26bc0508
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-17T09:57:37.960Z
    actor: claude-code-26bc0508
    action: transition
    from: in_progress
    to: done
    reason: null
  - at: 2026-12-17T14:07:41.571Z
    actor: claude-code-e07f53e4
    action: transition
    from: done
    to: ready
    reason: Restate the platform gap without attributing it to a person
  - at: 2026-12-17T14:07:42.335Z
    actor: claude-code-e07f53e4
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-17T14:07:42.782Z
    actor: claude-code-e07f53e4
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T14:07:43.224Z
    actor: claude-code-e07f53e4
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Undo a Bot's file changes

## Objective

A person working with a Bot sees which files a turn changed, reads the difference and restores the files as they were before that turn, from the chat where the work happened. Safety comes from records and easy undo (AGENTS.md "Minimum verification is the product default"), and Hermes keeps file checkpoints for exactly this.

## Scope

Included: the checkpoints Hermes took in a Bot Chat or topic, listed from the turn that made them; the difference of a checkpoint; restoring all files of a checkpoint or one file; a line in the chat that records who restored what; checkpoints on for every Bot Novogent creates unless the company turned them off.

Excluded: version control operations (commit, branch, push) and restoring anything other than files.

## Acceptance criteria

- [x] A turn that changed files shows which files changed and offers to restore them.
- [x] The person can read the difference of a checkpoint before restoring it.
- [x] Restoring brings the files back to the checkpoint, for all files or for one chosen file.
- [x] The chat records who restored which checkpoint, visible to everyone who opens it.
- [x] A checkpoint that can no longer be restored says why instead of failing silently.
- [x] Every new string exists in Turkish and English, and the chat passes the accessibility scan in light and dark.

## Verification

The Hermes-first check confirms `rollback.list`, `rollback.diff` and `rollback.restore` on the shared gateway of the development Hermes. `pnpm hermes:contract` gains a step that lists and, where the fake model can make a file change, restores a checkpoint; otherwise that restore is a named gap. API tests cover listing, the difference, restoring and a refused restore. A smoke spec opens a turn's changes, reads the difference and restores, at 390 px in Turkish with the accessibility scan in light and dark.

## Evidence

Commits: 6bbd3a1 (the capability), e996008 (a live reply keeps its change card once the history takes it over), 145ac39 (run cards wait for the chat's history; restores take the same rule in 6bbd3a1).

- `pnpm hermes:contract` against the development Hermes 1.0.5 with the fake model: the snapshot step lists a snapshot, reads and restores one file, then every file (kept 0, rewound true).
- `pnpm hermes:plugin`: 109 tests, including the hook taking a snapshot of the folder a task's paths resolve against and none for an unknown task.
- `pnpm --filter @novogent/api test` 338 pass (list, difference, restore, refused restore); `pnpm --filter @novogent/core test` 375 pass plus the restore placement test; `check-types` for `@novogent/hermes`, `@novogent/api`, `@novogent/core` and `web`; `pnpm lint`.
- `pnpm smoke restore.spec.ts` passes on the isolated stack: the live card offers the restore, the reply read back from the history offers it from its snapshot, the difference shows both lines, one file goes back from the keyboard and the chat records it, every file goes back while a hand edit stays and the reply leaves the chat, and snapshots off and a held chat each say so; the accessibility scan runs in light and dark at 390 px in Turkish.
- Disk cost measured with Hermes's own manager: a 20,020-file, 178 MB folder took 9.8 s and 180 MB for a Bot's first snapshot, 2.1 s for the next, and a second Bot's store took the same again.

Gaps: iOS and Android are not built (web and desktop only); the desktop shell shows the same web pages and has no run of its own here. A folder over 50,000 files gets no snapshot from Hermes, so its replies offer no restore. Hermes 1.0.5 stores no difference on a tool row, so a reply read back only from the history shows the restore without a change card.

## Notes

Existing pieces: the chat's change card (`apps/web/src/components/chat/change-card.tsx`) and `review.summary`.
