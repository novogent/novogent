---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - z4nu4lkl
  - oyac0jsj
plan: whp0uduc
reason: null
history:
  - at: 2026-12-21T22:10:44.390Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-21T22:17:43.964Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-21T22:18:11.550Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: transition
    from: draft
    to: ready
    reason: null
---

# Enforce assignments and protect work results

## Objective

Allow people to assign work to permitted Bots and receive the result without extending their rights through the board, automation or another Bot.

## Scope

Connect the task picker, [board router](../../../packages/api/src/routers/board.ts), Bot actions, routines, handover and delivery to the assignment decision. Resolve the current assignee and originating audience on creation, reassignment, execution and return. Cover work surfaced in goals, reports, cards, activity and links to a source conversation.

Keep deliberately company-visible work usable. Protect private inputs, references and results when work moves between people or Bots. Reuse directed messaging for a handoff and existing budget controls for execution. Keep the reporting hierarchy unchanged.

## Acceptance criteria

- [ ] A person with assignment permission can submit work through the actual picker and receive the result from the intended Bot.
- [ ] A person with messaging alone cannot assign or reassign work through a direct call, a template or a Bot acting on their behalf.
- [ ] A private source, attachment or result stays outside a broader board, report or handover unless it was explicitly shared with that audience.
- [ ] A scheduled or queued job whose permission was removed makes no new dispatch to the former target.
- [ ] A late result from an earlier assignment cannot reach a new assignee or an unintended conversation.

## Verification

Run the task flow from the web picker through actual board storage, a fake-model turn and the returned result. Pair it with API tests for a forbidden target, a stale queued execution and reassignment during delivery. Inspect dispatch counts, result visibility and the change log from each account.

## Evidence

At `c52b74dd`, the web client includes a `give-task` entry and the company layer has separate handover, budget and delivery owners.

## Notes

Leave work that loses an eligible assignee in a visible recoverable state for an authorized person. Do not silently give it to the main Bot or the reporting manager. Retry only after resolving the current authority and prior outcome.
