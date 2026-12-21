---
schemaVersion: 1
status: in_progress
priority: normal
owner: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
dependsOn:
  - 9beefikq
  - 449vym59
  - 1i1ic9ri
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:38.028Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:32:33.771Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:58.704Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T12:25:03.371Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
---

# Carry decisions and results across the company

## Objective

Give people one reliable account of what awaits them and what Bots did, regardless of where those Bots work.

## Scope

Own `packages/api/src/company/` decisions, replies, actions, cards, reports, and Hub logic, corresponding routers, For you, overview, and change history. Preserve escalations, precedents, closed policy items, options, deadlines, silence defaults, reversible decisions, held drafts, approval patterns, and the exact Bot, topic, or card that must receive the outcome.

Combine tool activity, reviews, weekly results, reports, scorecards, morning briefs, follow-ups, reminders, ratings, postponement, completion, and restore. Keep the existing data minimization and retention policy. Deduplicate deliveries by source event. Distinguish the saved answer, its delivery to a Bot, and an external effect. Retry only after resolving an uncertain outcome.

## Acceptance criteria

- [ ] An escalation from another home appears once and the answer returns to the originating work only.
- [ ] A deadline crossed while the server is absent resolves once when it returns.
- [ ] A held send stays held across a disconnect and cannot send twice after a lost receipt.
- [ ] A person follows a report, reminder, or activity entry to its own Bot and can undo the latest eligible change.

## Verification

Raise a real plugin escalation from a remote card. Answer it while its host is offline, restore the connection, and observe the resumed work. Race a deadline with an answer. Verify Hub counts, activity, report attribution, and refusal of a stale undo. Use a local fake destination to inspect the send count.

## Evidence

## Notes

One company owns the decision clock. Do not copy its schedulers into each installation or report a saved answer as a delivered message.
