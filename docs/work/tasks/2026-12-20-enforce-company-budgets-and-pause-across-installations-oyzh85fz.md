---
schemaVersion: 1
status: done
priority: normal
owner: null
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
  - at: 2026-12-21T05:48:53.757Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T05:48:53.964Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Enforce company budgets and pause across installations

## Objective

Show the actual cost of a Bot, team, and company across all homes. Enforce budget stops and Pause all even when machines disconnect.

## Scope

Own `packages/api/src/company/budget.ts`, `spend.ts`, `usage.ts`, the budget and usage screens, `packages/hermes/src/budget.ts`, and `hermes-plugin/budget.py`. Combine usage once by installation, Bot, period, model, and billing service. Include helper calls and memory usage, retain unknown prices and plan coverage, and preserve the existing treatment of unpriced work. Apply reporting changes immediately. Keep one owner for warnings, limits, and resume events.

Send scoped stops to the relevant homes. Gate new company turns, tools, peer work, channels, cron, and queued starts with current authority. Bound offline authority and display its expiry. Account for work already running and for each acknowledged, pending, or failed stop. Reconcile effective stops before admitting work after reconnect. Never clear a narrower stop with a broader resume.

## Acceptance criteria

- [x] Identical usage IDs on two homes count twice, while replay of a single charge counts once.
- [x] Missing usage is visible and cannot falsely release a limit or reset spend to zero.
- [x] A team stop affects all its homes and leaves an unrelated team working.
- [x] A disconnected home cannot start governed work on expired authority or be shown as stopped before confirmation.
- [x] Pause, restart, and resume preserve independent limits and produce one audit trail.

## Verification

Drive a priced fixture across a threshold with concurrent activity on two homes, then test an unpriced model. Trigger pause during a partition. Inspect the real plugin refusal, local stop status, UI totals, and next scheduled attempt after recovery. Use no paid calls.

## Evidence

- deec103, e85f6b4 and 759b8a5 combine home-scoped analytics snapshots, preserve a missing Bot's reading, count auxiliary calls and charge the company's own memory calls once. A replay, a lost day, an offline month boundary and a priced memory call all have regression coverage.
- 7298625, 2def488, 308effa, 7fc12f3 and 4a01783 route holds, interruptions and releases by binding. Tests cover two equal profile names crossing one team limit, a separate local stop, identical card IDs and a release retried after reconnect. f5543bd, 50e328c, aadf165 and 10980e2 cover independent sentinels, a partition, two desk restarts, one event per decision and observed delivery.
- 128 API tests, 3 server socket tests, 4 Hermes budget tests and 174 plugin tests passed. API, server, web, i18n and Hermes types, the schema check, the Hermes contract and the skill check passed. The isolated company-pause and usage browser run passed 3 tests. The budget run passed 7, including the unpriced model, a held routine for 150 seconds, a resumed run, team coverage and the warning and stop.
- Local TLS with two real development homes, a disposable company and the fake model on 5734 returned matching concurrent readings for 16 distinct Bots with no gaps. A one-cent limit stopped only the secondary default. Its local file and receipt agreed, its live plugin refused a turn without a new model call, lifting the limit removed the file, and a one-shot local routine completed. The temporary credentials, publication and profile settings were retired or restored.

## Notes

Report the maximum stale interval and any in-flight cost separately. Do not promise instantaneous cancellation across a network partition.

Managed hooks grant one call and never cache offline permission. The callback timeout is five seconds. The budget desk polls 20 seconds after a completed check while a rule exists and 15 minutes otherwise. Collection, delivery and work already in progress can add time and cost. Hermes 1.0.7 skips some hooks as noted in ADR-024. Keep new homes pending until admission can protect those paths and the shared workspace. The TLS run used two homes on one Mac and a test-only admission. It does not establish support across physical machines or native clients.
