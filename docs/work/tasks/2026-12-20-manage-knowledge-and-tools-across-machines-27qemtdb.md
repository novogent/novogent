---
schemaVersion: 1
status: in_progress
priority: normal
owner: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
dependsOn:
  - bgye3cji
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:36.908Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:31:43.577Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:57.519Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T09:21:36.570Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
---

# Manage knowledge and tools across machines

## Objective

Let people manage a Bot's abilities on its own machine and share company knowledge with selected Bots anywhere in the company.

## Scope

Own `abilities` and `capabilities`, `packages/hermes/src/skills.ts`, `skill-writing.ts`, `skill-files.ts`, toolsets, plugins, and the knowledge and abilities screens. Read capability and plugin versions from each target. Preserve search, scan, install, setup progress, enable, disable, source inspection, tool configuration, and the skill change ledger.

Keep one editable company skill folder under the shared file contract. Preserve per-Bot skills, readers, use modes, new-Bot defaults, sharing, archive, undo, and warm prompt refresh. Report which homes applied a change. Reconcile a missed version before running the affected skill.

## Acceptance criteria

- [ ] A skill shared with two Bots is available at the same revision on both homes and withheld from a third Bot.
- [ ] Revoking access prevents later use even after an offline Bot returns.
- [ ] Two private skills with the same name retain independent edits, history, and undo.
- [ ] A missing plugin or failed installation reports the target and does not change another home.

## Verification

Trace a skill from editing to reading it in a real development Bot session on the other home. Check disabled readers and newly created Bots. Exercise an interrupted installation using the catalog fixture and confirm a stale save cannot overwrite a newer revision.

## Evidence

## Notes

Keep executables and tools host-local. Never treat a successful plugin check on the company's original machine as evidence for another installation.
