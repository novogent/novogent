---
schemaVersion: 1
status: in_progress
priority: normal
owner: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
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
---

# Authenticate each installation and its Bot actions

## Objective

Let a Bot on any approved host use Novogent actions with exactly the authority of its actual turn. Preserve the source of every recorded effect.

## Scope

Update `packages/api/src/company/channel.ts`, `company/start.ts`, `bot-calls.ts`, `apps/server/src/index.ts`, and `hermes-plugin/`. Issue isolated local channel grants per root. Relay typed tool, memory, action, approval, and reply calls over the enrolled connection. Derive installation from that connection, validate the profile and session there, and bind the actual submission to its author. Reject a caller-supplied identity. Scope request IDs, file handoffs, and callback lifetimes.

Keep the one oRPC catalog, procedure builders, guide, and secret and scan cards. Bind requests to the initiating person, Bot, chat, target, and action. Preserve prompt sections, notes after compaction, approvals, held sends, and action history. Stop prior listeners and invalidate old grants on reconnect.

## Acceptance criteria

- [ ] A Bot action produces the same authorized result as the person could obtain, with the correct Bot recorded as actor.
- [ ] A routine, teammate message, or hidden turn gains no person's privileges by matching another home's submission.
- [ ] A replayed callback or a response from the wrong machine cannot satisfy a secret, scan, or approval request.
- [ ] Loss of one plugin channel gives an explicit failure for that host while another Bot continues to work.

## Verification

Drive a fake-model tool turn through discovery and execution. Inspect the changed company row and audit trail. Submit matching local IDs from two hosts, rotate one channel, and check refused calls leave no writes or secret material. Exercise `pnpm hermes:plugin` and the real host callback path.

## Evidence

## Notes

The loopback check remains local to each installation. Never make the existing local plugin endpoints public or send a person's session cookie to Hermes.
