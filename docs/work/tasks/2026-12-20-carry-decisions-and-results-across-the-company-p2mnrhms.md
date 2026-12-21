---
schemaVersion: 1
status: done
priority: normal
owner: null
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
  - at: 2026-12-21T12:48:58.757Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T12:48:59.007Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Carry decisions and results across the company

## Objective

Give people one reliable account of what awaits them and what Bots did, regardless of where those Bots work.

## Scope

Own `packages/api/src/company/` decisions, replies, actions, cards, reports, and Hub logic, corresponding routers, For you, overview, and change history. Preserve escalations, precedents, closed policy items, options, deadlines, silence defaults, reversible decisions, held drafts, approval patterns, and the exact Bot, topic, or card that must receive the outcome.

Combine tool activity, reviews, weekly results, reports, scorecards, morning briefs, follow-ups, reminders, ratings, postponement, completion, and restore. Keep the existing data minimization and retention policy. Deduplicate deliveries by source event. Distinguish the saved answer, its delivery to a Bot, and an external effect. Retry only after resolving an uncertain outcome.

## Acceptance criteria

- [x] An escalation from another home appears once and the answer returns to the originating work only.
- [x] A deadline crossed while the server is absent resolves once when it returns.
- [x] A held send stays held across a disconnect and cannot send twice after a lost receipt.
- [x] A person follows a report, reminder, or activity entry to its own Bot and can undo the latest eligible change.

## Verification

Raise a real plugin escalation from a remote card. Answer it while its host is offline, restore the connection, and observe the resumed work. Race a deadline with an answer. Verify Hub counts, activity, report attribution, and refusal of a stale undo. Use a local fake destination to inspect the send count.

## Evidence

- On two development Hermes homes over TLS, escalations from a companion card and a separate topic persisted while offline. After reconnect and two catch-ups the card reopened with one comment, each answer appeared once in its intended conversation and neither reached the primary namesake.
- 84 API tests and 181 plugin tests passed, including deadlines after restart, competing answers, reminders, undo, report attribution and a refused second external send after receipt loss. The browser card journey passed rating, postponement, undo and completion.

## Notes

One company owns the decision clock. Do not copy its schedulers into each installation or report a saved answer as a delivered message.

A delivered answer means Hermes accepted that turn. It does not assert that a tool ran. Wait for the transcript before closing the test companion because a disconnected policy check blocks model work.
