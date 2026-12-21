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
  - at: 2026-12-20T23:26:35.624Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:29:54.097Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:56.440Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T04:31:07.895Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
---

# Apply company policy and reporting lines across machines

## Objective

Keep one organization and one enforceable policy as owners add machines and people work with Bots across them.

## Scope

Own `packages/api/src/company/` organization, policy, setup, audit, and handover logic, their routers, `hermes-plugin` instructions and enforcement, and the Company screens. Keep one member per person or bound Bot. Preserve reporting lines, team leads, directory entries, titles, permissions, appearance, readiness, and the main and review Bot selections. Ensure company startup schedules deadlines and publishes instructions once per intended recipient.

Distribute the applicable revision of goals, directory, conduct, answer rules, and policy to each home. Refresh warm sessions. Reject conflicting updates and record acknowledgements. Preserve escalation thresholds, approval modes, and the rule that holds external sends as drafts. Keep one change log with actor, target, prior value, and recorded undo.

## Acceptance criteria

- [ ] Two namesakes can report to different people and appear under the right leaders after a restart.
- [ ] A policy change reaches an existing chat and a new routine on each home before they can perform a governed action.
- [ ] A disconnected member stays on the chart and cannot use a stale grant to bypass a tighter rule.
- [ ] Undo and a team handover affect the intended members and report unfinished parts without reverting newer work.

## Verification

Move a Bot between teams through Organization, then change policy while its home is offline. Verify the directory and enforced behavior from a real plugin turn after reconnection. Exercise a stale undo and a job whose deadline passed during restart. Check the database and applied revisions at both homes.

## Evidence

## Notes

Keep company facts in one database. Published files are derived inputs to Hermes. The absence of a host from a partial response never authorizes removal from the organization.
