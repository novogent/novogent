---
schemaVersion: 1
status: done
priority: normal
owner: null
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
  - at: 2026-12-21T09:54:59.632Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T09:54:59.899Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Manage knowledge and tools across machines

## Objective

Let people manage a Bot's abilities on its own machine and share company knowledge with selected Bots anywhere in the company.

## Scope

Own `abilities` and `capabilities`, `packages/hermes/src/skills.ts`, `skill-writing.ts`, `skill-files.ts`, toolsets, plugins, and the knowledge and abilities screens. Read capability and plugin versions from each target. Preserve search, scan, install, setup progress, enable, disable, source inspection, tool configuration, and the skill change ledger.

Keep one editable company skill folder under the shared file contract. Preserve per-Bot skills, readers, use modes, new-Bot defaults, sharing, archive, undo, and warm prompt refresh. Report which homes applied a change. Reconcile a missed version before running the affected skill.

## Acceptance criteria

- [x] A skill shared with two Bots is available at the same revision on both homes and withheld from a third Bot.
- [x] Revoking access prevents later use even after an offline Bot returns.
- [x] Two private skills with the same name retain independent edits, history, and undo.
- [x] A missing plugin or failed installation reports the target and does not change another home.

## Verification

Trace a skill from editing to reading it in a real development Bot session on the other home. Check disabled readers and newly created Bots. Exercise an interrupted installation using the catalog fixture and confirm a stale save cannot overwrite a newer revision.

## Evidence

- 5ea84fea and 52dbab3d keep the desired use per company Bot ID, reconcile document versions and switches before admission, and execute skill, catalog, plugin and tool actions on the selected installation.
- Two development homes connected over TLS on one Mac. Two private skills with identical names had independent versions, history and undo. The wrong reader could not undo a change. A company skill had the same revision on both homes. A fake-model recall turn saw the instruction only for the chosen reader. After a companion edit, the same Bot Chat saw the updated instruction and a stale save failed. A newly created Bot started with it off. A revocation made during disconnection was active before admission on reconnect. A missing plugin installation reported failure on the selected home.
- 67 API and four server tests passed. Eight focused API tests including an interrupted catalog install and five cache tests passed on the later rerun. All seven selected browser cases passed, including sharing, editing, removing and restoring a skill. Hermes, API, server, i18n and web types, migration validation, the single and paired gateway contracts and the skill catalog check passed.

## Notes

Keep executables and tools host-local. Never treat a successful plugin check on the company's original machine as evidence for another installation.

Only validated text bundles travel. Linked files, executables and private configuration stay on their original machine. Content filters cannot infer all secrets from arbitrary prose. A physical second machine and native clients were not used.
