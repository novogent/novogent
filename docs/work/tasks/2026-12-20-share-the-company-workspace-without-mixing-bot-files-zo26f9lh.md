---
schemaVersion: 1
status: in_progress
priority: normal
owner: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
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
---

# Share the company workspace without mixing Bot files

## Objective

Let people and Bots share the company folder while keeping each installation's local files and each Bot's changes unambiguous.

## Scope

Own `packages/hermes/src/folder.ts`, file readers, deliverables, checkpoints, `packages/api/src/files/`, the file routes, plugin workspace mapping, and Files UI. Keep one authoritative company namespace. Resolve each Bot's working directory on its host. Use a scoped file service or a proven shared mount with the same version checks. Never assume a server path exists on another machine. Propagate only authorized content and commit changes against the version read.

Cover browse, search, preview, raw download, uploads, edits, renames, trash, restore, history, linked images, chat attachments, delivered files, and per-turn diffs. Scope temporary files and caches by home, Bot, and conversation. Preserve file type, size, and containment checks after link resolution on the serving host.

## Acceptance criteria

- [ ] A remote Bot edits a shared file that a person and another home read at the same revision.
- [ ] A same-named local output stays private to its owning context until explicitly shared.
- [ ] Concurrent edits surface a conflict and never silently replace the newer content.
- [ ] Checkpoint restore targets only the intended files and refuses a stale or unsafe recovery.

## Verification

Use two distinct absolute roots. Send an attachment, edit it remotely, read it from Files, inspect the diff, and undo. Interrupt a transfer before publication. Test a stale version, a link outside the root, and a download grant for another home. Check file contents on both sides.

## Evidence

## Notes

Keep credentials, home configuration, and unrelated computer files out of the company namespace. Use this same file contract for shared skills, templates, apps, and goal measurements.
