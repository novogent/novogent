---
schemaVersion: 1
status: in_progress
priority: normal
owner: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
dependsOn:
  - yaj1wcs4
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:35.780Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:29:54.561Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:56.590Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T05:12:18.913Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
---

# Enforce company budgets and pause across installations

## Objective

Show the actual cost of a Bot, team, and company across all homes. Enforce budget stops and Pause all even when machines disconnect.

## Scope

Own `packages/api/src/company/budget.ts`, `spend.ts`, `usage.ts`, the budget and usage screens, `packages/hermes/src/budget.ts`, and `hermes-plugin/budget.py`. Combine usage once by installation, Bot, period, model, and billing service. Include helper calls and memory usage, retain unknown prices and plan coverage, and preserve the existing treatment of unpriced work. Apply reporting changes immediately. Keep one owner for warnings, limits, and resume events.

Send scoped stops to the relevant homes. Gate new company turns, tools, peer work, channels, cron, and queued starts with current authority. Bound offline authority and display its expiry. Account for work already running and for each acknowledged, pending, or failed stop. Reconcile effective stops before admitting work after reconnect. Never clear a narrower stop with a broader resume.

## Acceptance criteria

- [ ] Identical usage IDs on two homes count twice, while replay of a single charge counts once.
- [ ] Missing usage is visible and cannot falsely release a limit or reset spend to zero.
- [ ] A team stop affects all its homes and leaves an unrelated team working.
- [ ] A disconnected home cannot start governed work on expired authority or be shown as stopped before confirmation.
- [ ] Pause, restart, and resume preserve independent limits and produce one audit trail.

## Verification

Drive a priced fixture across a threshold with concurrent activity on two homes, then test an unpriced model. Trigger pause during a partition. Inspect the real plugin refusal, local stop status, UI totals, and next scheduled attempt after recovery. Use no paid calls.

## Evidence

## Notes

Report the maximum stale interval and any in-flight cost separately. Do not promise instantaneous cancellation across a network partition.
