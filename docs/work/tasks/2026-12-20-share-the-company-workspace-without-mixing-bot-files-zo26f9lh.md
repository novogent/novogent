---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn:
  - 9ikn3398
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:35.935Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:29:54.937Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:56.736Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T05:48:54.178Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T06:36:44.777Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T06:36:44.991Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Share the company workspace without mixing Bot files

## Objective

Let people and Bots share the company folder while keeping each installation's local files and each Bot's changes unambiguous.

## Scope

Own `packages/hermes/src/folder.ts`, file readers, deliverables, checkpoints, `packages/api/src/files/`, the file routes, plugin workspace mapping, and Files UI. Keep one authoritative company namespace. Resolve each Bot's working directory on its host. Use a scoped file service or a proven shared mount with the same version checks. Never assume a server path exists on another machine. Propagate only authorized content and commit changes against the version read.

Cover browse, search, preview, raw download, uploads, edits, renames, trash, restore, history, linked images, chat attachments, delivered files, and per-turn diffs. Scope temporary files and caches by home, Bot, and conversation. Preserve file type, size, and containment checks after link resolution on the serving host.

## Acceptance criteria

- [x] A remote Bot edits a shared file that a person and another home read at the same revision.
- [x] A same-named local output stays private to its owning context until explicitly shared.
- [x] Concurrent edits surface a conflict and never silently replace the newer content.
- [x] Checkpoint restore targets only the intended files and refuses a stale or unsafe recovery.

## Verification

Use two distinct absolute roots. Send an attachment, edit it remotely, read it from Files, inspect the diff, and undo. Interrupt a transfer before publication. Test a stale version, a link outside the root, and a download grant for another home. Check file contents on both sides.

## Evidence

- Two development Hermes homes with distinct absolute roots and a loopback TLS connection shared one company folder. A real companion plugin call edited an uploaded file. The primary and Files saw identical bytes and version. A namesake's local output was unchanged. A competing write was rejected and undo restored the shared revision.
- A 1,595,000 byte attachment crossed the connection in verified chunks. Only its destination returned the same bytes. Tests rejected an interrupted upload, corrupt digest, replay, crossed connection, changed download and symlink escape. Concurrent saves to the same resolved file produced one winner and one conflict.
- A companion topic's real edit produced a diff. The API rejected an unreviewed selection and an old version. A reviewed restore changed only the intended file and left one company receipt. The installed Hermes contract covered single-file and whole restores. Checkpoint tests refused unsafe paths, a different conversation and truncated changes.
- Scoped checks passed for Hermes, API, server, web and translations, as did plugin doctor and 175 plugin tests, lint, validation and the skill catalog.
- The first whole restore was refused because the shared development workspace contained nested Git repositories. The harness now provisions a private installation workspace for every run. All nine browser checks passed on that isolated stack, including preservation of a hand edit, undo and the chat receipt. The harness typecheck and all 431 tooling tests passed.

## Notes

Keep credentials, home configuration, and unrelated computer files out of the company namespace. Use this same file contract for shared skills, templates, apps, and goal measurements.

The two roots ran on one Mac with the fake model. External editors do not participate in Novogent's save queue. Grants are connection scoped. The chat task owns renewed offers when replaying a remote topic after reconnect. The rich output task owns its embedded previews. The recovery gate still needs a second physical host.
