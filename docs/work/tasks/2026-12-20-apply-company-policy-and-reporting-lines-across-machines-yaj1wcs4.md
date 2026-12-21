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
  - at: 2026-12-21T05:12:18.486Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T05:12:18.698Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Apply company policy and reporting lines across machines

## Objective

Keep one organization and one enforceable policy as owners add machines and people work with Bots across them.

## Scope

Own `packages/api/src/company/` organization, policy, setup, audit, and handover logic, their routers, `hermes-plugin` instructions and enforcement, and the Company screens. Keep one member per person or bound Bot. Preserve reporting lines, team leads, directory entries, titles, permissions, appearance, readiness, and the main and review Bot selections. Ensure company startup schedules deadlines and publishes instructions once per intended recipient.

Distribute the applicable revision of goals, directory, conduct, answer rules, and policy to each home. Refresh warm sessions. Reject conflicting updates and record acknowledgements. Preserve escalation thresholds, approval modes, and the rule that holds external sends as drafts. Keep one change log with actor, target, prior value, and recorded undo.

## Acceptance criteria

- [x] Two namesakes can report to different people and appear under the right leaders after a restart.
- [x] A policy change reaches an existing chat and a new routine on each home before they can perform a governed action.
- [x] A disconnected member stays on the chart and cannot use a stale grant to bypass a tighter rule.
- [x] Undo and a team handover affect the intended members and report unfinished parts without reverting newer work.

## Verification

Move a Bot between teams through Organization, then change policy while its home is offline. Verify the directory and enforced behavior from a real plugin turn after reconnection. Exercise a stale undo and a job whose deadline passed during restart. Check the database and applied revisions at both homes.

## Evidence

- Directory and policy changes in `e8058fa`, `672101a` and `acf49c7` keep an admitted home on the chart across a disconnect. The socket test checks both receipts and one audit entry after reconnect. The API tests cover separate managers for two default profiles, stale writes and a deadline that expired during a restart.
- Two development Hermes 1.0.7 homes on one Mac used local TLS and the fake model. While the companion was offline the company changed a reporting line, held external sends and lowered the threshold from $43.21 to $12.34. On reconnect the old revision failed. The directory, scoped role file, existing chat, authenticated plugin action and a one-shot local routine used the new settings. The test removed the job and restored the profiles. Admission was explicit in the disposable database.
- `cff5b2f` covers handover undo after a later reassignment or a new reporting cycle. The latter failed before the change. All 35 handover, organization and decision tests passed. `cd139c8` keeps setup and readiness aware of the other homes. Two namesakes with one and seven chats yielded eight online and an unknown total offline. All 27 setup, readiness, installation and remote tests passed.
- The publication checks passed 129 API tests, three server tests, both type checks, the plugin doctor and 173 Python tests, the Hermes contract and the database migration check. Browser smoke passed six organization cases and two setup cases. The initial company and reports run had a missed page proof and an ambiguous scorecard selector. After `7c0ac4a` all six cases in the focused rerun passed, including a warm primary chat and review routines. The initial page failure did not reproduce.

## Notes

Keep company facts in one database. Published files are derived inputs to Hermes. The absence of a host from a partial response never authorizes removal from the organization.

The shared policy is enforced at the hooks Hermes calls. ADR-024 records the model hook gaps in Hermes 1.0.7. Automatic admission still requires the budget and workspace checks. Separate computers and native iOS and Android remain unverified.
