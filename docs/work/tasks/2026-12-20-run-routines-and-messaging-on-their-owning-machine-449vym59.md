---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn:
  - zhpv48ph
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:37.710Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:32:33.139Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:58.394Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T10:43:22.868Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T12:03:25.014Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T12:03:25.258Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Run routines and messaging on their owning machine

## Objective

Let people manage routines and external messaging for any Bot without triggering work on another home or sending a message twice.

## Scope

Own `packages/api/src/routines/`, `routers/routines.ts`, `routers/messaging.ts`, `packages/hermes/src/routine-hooks.ts`, scheduler and messaging modules, and their screens. Keep cron jobs, schedules, time zones, blueprints, delivery targets, pause, edit, manual runs, cancellation, history, and recent results on the owning Hermes. Install company review, briefing, and reminder routines once per intended owner.

Bind incoming webhook addresses and signatures to one immutable target. Preserve raw request verification through the appropriate listener, including same-host port isolation. Route every platform's setup and pairing, scan, allow list, configuration, outgoing hold, and gateway restart to the intended host. Detect conflicting channel ownership and make unresolved delivery explicit.

## Acceptance criteria

- [x] Identical routine and route names on two machines remain independent in the list and run history.
- [x] A correctly signed test hook runs on one intended home and a wrong-home signature starts nothing.
- [x] An offline scheduler is visible and reconnect does not duplicate a scheduled run or webhook.
- [x] Changing a messaging account or restarting its gateway leaves other installations' sessions and channels intact.

## Verification

Exercise a real development cron path and local signed hook. Check job history and destination files. Use local messaging substitutes for platform setup, scan, inbound routing, held sends, and delivery receipts. Test a lost reply after acceptance without sending anything externally.

## Evidence

- d164a16 and c09285ed route scheduler, blueprint, listener, access and channel operations through a verified binding. The communication tests cover two equal names, same job and run IDs, a stopped reader, independent restart and account reservations after lost responses.
- The API run passed 227 tests. The hook tests delivered exact signed bytes to one of two same-name routes, including a full-size body over the peer link. They rejected the wrong signature, oversized bodies, a foreign subscription and a duplicate after a lost response. The board and routine changes also passed server, web, catalog and smoke type checks.
- The development browser ran a signed webhook and a scheduled job through the installed gateway and fake model. All ten routine cases passed across the initial and focused reruns. Eight messaging cases passed. The desktop routine case displayed its result in the chat. The plugin suite passed 175 tests.

## Notes

The owner's company address is the public entry point. Keep raw Hermes listeners private. Preserve the existing webhook authentication and the authorization boundary for real deliveries.

The messaging and delivery tests use local substitutes. No Telegram, WhatsApp or other external message was sent. The physical-machine trial and native iOS and Android evidence remain separate.
