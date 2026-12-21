---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn:
  - d5qi6dvp
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:35.461Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:29:53.747Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:56.240Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T03:49:17.201Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T04:31:07.458Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T04:31:07.676Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Authenticate each installation and its Bot actions

## Objective

Let a Bot on any approved host use Novogent actions with exactly the authority of its actual turn. Preserve the source of every recorded effect.

## Scope

Update `packages/api/src/company/channel.ts`, `company/start.ts`, `bot-calls.ts`, `apps/server/src/index.ts`, and `hermes-plugin/`. Issue isolated local channel grants per root. Relay typed tool, memory, action, approval, and reply calls over the enrolled connection. Derive installation from that connection, validate the profile and session there, and bind the actual submission to its author. Reject a caller-supplied identity. Scope request IDs, file handoffs, and callback lifetimes.

Keep the one oRPC catalog, procedure builders, guide, and secret and scan cards. Bind requests to the initiating person, Bot, chat, target, and action. Preserve prompt sections, notes after compaction, approvals, held sends, and action history. Stop prior listeners and invalidate old grants on reconnect.

## Acceptance criteria

- [x] A Bot action produces the same authorized result as the person could obtain, with the correct Bot recorded as actor.
- [x] A routine, teammate message, or hidden turn gains no person's privileges by matching another home's submission.
- [x] A replayed callback or a response from the wrong machine cannot satisfy a secret, scan, or approval request.
- [x] Loss of one plugin channel gives an explicit failure for that host while another Bot continues to work.

## Verification

Drive a fake-model tool turn through discovery and execution. Inspect the changed company row and audit trail. Submit matching local IDs from two hosts, rotate one channel, and check refused calls leave no writes or secret material. Exercise `pnpm hermes:plugin` and the real host callback path.

## Evidence

- `0f5737c`, `7eaf13f`, `46641f5` and `cf210cd` bind the local grant, connection, profile proof, active submission and person. The API and server selections passed 71 and 3 tests. The two Bot action browser tests passed with the fake model. They covered owner and member access and the Bot audit actor.
- Over WSS on one Mac, two real development Hermes 1.0.7 homes and an isolated company exercised discovery, an owner setting, goal creation, Bot attribution and refusal after the authorizing turn ended. The fixture set admission only in that disposable database after proving the pending home had no access. Disconnect retired the listener. `df51370` covers simultaneous calls with matching local IDs, one unavailable listener and a working sibling.
- `840b8b0` and `fbe0017` bind card revisions to the person, connection, Bot, topic, row and action input. Forty focused API tests and three browser tests passed. A second WSS run read both real plugin requests, returned a refusal mark to the issuing chat and verified that the card page omitted the rest of the answer.
- `e5e1158` correlates approval reports with the gateway queue ID. Three Hermes ask tests, ten API tests and three browser checks passed. The installed gateway queue test verified the hook handoff without running a command. The API rejects replay, ambiguity and foreign or expired receipts. The API, server, core and web type checks, `pnpm hermes:contract` and `pnpm skills:check` passed.
- `pnpm hermes:plugin` passed 167 tests. Plugin doctor confirmed 18 tools and 17 hooks after the missing compaction declaration was added.

## Notes

The loopback check remains local to each installation. Never make the existing local plugin endpoints public or send a person's session cookie to Hermes.

The two-home checks cover the callback transport with a readiness fixture. Normal enrollment still waits for policy, budget and file readiness. No physical second machine, live provider, delivery or deployment was exercised. The Hermes contract ran in the shared checkout with a separate uncommitted import in its script.
