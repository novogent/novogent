---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn:
  - ye2ewv1u
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:37.544Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:32:32.841Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:58.151Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T10:43:22.636Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T12:06:52.845Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T12:06:53.131Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Assign and track work across Hermes boards

## Objective

Show one Board where a person or Bot can assign work to a teammate on any home and follow the result to the original goal.

## Scope

Own `packages/api/src/company/board.ts` and `goals.ts`, `packages/hermes/src/kanban.ts`, the Board and Goals procedures and screens, and the plugin's `assign_work` and `report_metric` paths. Combine Hermes boards using the owning installation and card ID. Keep Hermes authoritative for dispatch, history, progress, comments, dependencies, and completion. Choose the assignee's home at creation. Use the designated company board for unassigned work.

For cross-home reassignment, suspend the original claim before transferring execution. Keep one logical reference and traceable history. Resume only after reconciling source and destination state. Preserve create, edit, move, comment, assign, block, release, and goal mode. Keep company goals, projects, archived items, measurements, and scorecard links consistent.

## Acceptance criteria

- [x] A person assigns a card to a remote Bot and sees one worker's progress and completed result on the same board.
- [x] A Bot assigns work across homes and the resulting measurement names the correct project and source file.
- [x] A blocked parent, active claim, or interruption cannot leave two runnable copies.
- [x] Losing one board labels partial results and does not erase another board's card with the same ID.

## Verification

Trace Give task and a plugin assignment through real Hermes dispatch and the card detail page. Interrupt reassignment after destination creation. Inspect both dispatchers, operation receipts, comments, goal links, and the negative case where a running card must refuse transfer.

## Evidence

- f749a09 and c09285ed keep the company card ID and project link while a worker changes homes. The handoff tests lost the create response, then the assignment response. Each retry kept one runnable copy. The tests cover existing claims, dependencies, namesakes, equal native card IDs, comments, concurrent assignment and unavailable boards.
- A local TLS run with two installed Hermes gateways and the fake model transferred a blocked card and preserved its earlier comment. The source was archived, and the company board showed one matching card on the destination. A second run assigned work directly to the companion, then used the companion plugin channel to assign a project card to the primary. Each card had exactly one start and completion and its own result. The measurement, source file, goal, project, caller and assignee matched in the isolated store.
- Seven browser cases passed including the phone form, live completion in a second tab, activity, comments, reassignment, drag, keyboard, offline and partial boards. The Electron card case passed. The focused API rerun passed fourteen tests and four server tests after mapping native IDs for roster and report links.

## Notes

Do not mount a shared writable SQLite file across machines. Resolve the ownership of a dependency before dispatch. A queued handoff is not a completed card.

Both Hermes homes ran on the same Mac. The account, database, project and measurement were test fixtures. The physical-host journey is tracked separately.
