---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn:
  - 1i1ic9ri
  - 449vym59
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:37.859Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:32:33.466Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:58.548Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T12:25:03.143Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T12:47:03.411Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T12:47:03.649Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Keep shared and private memory separate across machines

## Objective

Let Bots learn and recall the right facts across the company without joining unrelated private conversations or widening workspace access.

## Scope

Own `packages/memory`, `packages/api/src/memory/`, both memory routers, `hermes-plugin/memory/`, and the Memory screens. Preserve each profile's built-in notes, learning controls, edit and forget. Keep Honcho optional, its keys on the authorized server, company facts shared, private workspaces separate as defined by ADR-026, and linked workspaces read-only. Distinguish an installation's execution location from permission to read a memory.

Use stable identities in peer and session keys, turn authors, teams, room membership, and recall. Preserve team learning rules, handover, correction, search, consolidation, and undo. Keep one authorized memory Bot, its review routine and reminders. Route model and embedding requests to the configured service with dimension checks and usage accounting. Degrade honestly when recall is unavailable.

## Acceptance criteria

- [x] Equal profile, room, and session names cannot merge unrelated private facts.
- [x] A company fact reaches its intended readers while a linked private workspace remains read-only.
- [x] Changing a lead or moving a Bot changes recall at the next authorized turn, with traceable handover and undo.
- [x] Reconnect neither repeats a synced turn nor creates a second memory Bot or daily review.

## Verification

Test built-in memory with Honcho off. With development Honcho and its stand-in model, drive the plugin from two homes and examine recalled facts, authors, team membership, and costs. Interrupt handover, revoke a link, and test a service outage. Confirm the UI distinguishes unavailable recall from no matches.

## Evidence

- Real development gateways on one Mac and an isolated Honcho 3.6.0 with the model stand-in. Identical session names and event ids kept separate authors and private conversations, replay wrote once, shared recall crossed homes and unauthorized group writes failed.
- Seven Honcho browser scenarios passed, including unavailable service, read-only linked recall, cost, undo and keeper setup. Four built-in memory and learning scenarios passed. The memory package passed 16 tests, the API selection passed 26 and the plugin passed 178 tests with its doctor.

## Notes

Keep private chat out of the shared workspace. Verify the approved workspace mapping before writing. A new execution host alone never grants access to historical conversations.

The development Honcho fixture and its local connection material were removed after verification. Physical separation remains in the final acceptance task.
