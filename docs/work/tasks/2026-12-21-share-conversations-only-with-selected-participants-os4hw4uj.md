---
schemaVersion: 1
status: done
priority: high
owner: null
dependsOn:
  - z4nu4lkl
  - oyac0jsj
plan: whp0uduc
reason: null
history:
  - at: 2026-12-21T22:10:43.176Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-21T22:17:40.704Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-21T22:18:11.091Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-22T01:29:17.684Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-22T02:26:05.222Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-22T02:26:06.176Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Share conversations only with selected participants

## Objective

Let selected teammates work together in a clearly marked shared conversation while everyone else's conversations with the Bot stay private.

## Scope

Use [groups](../../../packages/api/src/routers/groups.ts), topics and existing conversation controls to start a new shared discussion. Require the relevant shared permission and explicit participation for every person. Check each participating Bot and directed request separately. Give participants an audience preview before they send, including on phone web and desktop.

Handle history, replies, attachments, membership changes and removal. Define the visible history when the audience grows. Keep the private entry and its contents intact. Do not automatically publish a private thread, even when the people share an assignment.

## Acceptance criteria

- [x] An eligible creator can select participants and start a shared conversation that each participant can reopen with its audience visible.
- [x] A person assigned to the same Bot but absent from the participant list cannot discover or join the thread by URL.
- [x] An invited person who lacks shared permission receives no content, even after accepting a stale invitation.
- [x] Adding a participant exposes no earlier messages or files outside the audience that received them. A new conversation can carry the expanded audience.
- [x] Removing a participant blocks further reads and replies while the remaining participants keep their conversation.

## Verification

Use independent browser sessions for the creator, an invited teammate and an uninvited user of the same Bot. Exercise creation, reply, a forwarded link and membership changes. Compare persisted audiences and returned history, including an attachment. Run the affected group and topic tests and the owning smoke spec.

## Evidence

**Behavior.** A conversation with chosen participants is one topic of a Bot, or a group of two or more Bots, recorded in `shared_conversation` and `shared_participant`. Taking part needs both the recorded place and `share` on every Bot in it. Losing `share` ends the place, and giving the right back does not restore it. Nobody is added to a conversation that exists, so earlier messages and files never reach a larger audience; more people means a new conversation. A send names the readers its writer saw, and the server answers 409 `AUDIENCE_CHANGED` and keeps the message with its writer when they changed.

**Browser, development Hermes 1.0.8 and the fake model.** `shared-conversations.spec.ts` runs three independent accounts, two of them with rights on the same Bots: the owner picks one teammate and starts a topic with a file in it, the teammate opens it from their own list, reads who takes part, replies and fetches the file. The third account finds neither the topic nor the group by its address or its API. The same holds for a group. Removing the teammate ends their reads and replies while the owner goes on, and giving the right back opens nothing. `groups.spec.ts`, the two-person chat test and the three topic tests of `shell.spec.ts` pass too.

**Tests.** API suite 748 of 748, with `shared.test.ts` for stale invitations, changed readers, removal, lost rights and the change log. `packages/hermes` 125 of 125, `packages/auth` 4 of 4, `packages/core` 446 of 446. Types of api, web, server, core, auth, hermes and e2e, `pnpm lint`, `pnpm validate`, `pnpm skills:check` and `pnpm db:check` are clean.

**Open, by name.** iOS and Android are not built. The migration is not applied to the development database. A file inside a shared topic opens for whoever may talk with its Bot; naming the conversation it belongs to is task `ee39xrcp`.

## Notes

Granting a Bot permission alone must never add a person to an existing discussion. Recheck the audience at send time. If it changed during composition, preserve the draft for the sender without sending to new recipients.
