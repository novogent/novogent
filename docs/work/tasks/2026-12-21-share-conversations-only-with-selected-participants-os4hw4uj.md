---
schemaVersion: 1
status: ready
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
---

# Share conversations only with selected participants

## Objective

Let selected teammates work together in a clearly marked shared conversation while everyone else's conversations with the Bot stay private.

## Scope

Use [groups](../../../packages/api/src/routers/groups.ts), topics and existing conversation controls to start a new shared discussion. Require the relevant shared permission and explicit participation for every person. Check each participating Bot and directed request separately. Give participants an audience preview before they send, including on phone web and desktop.

Handle history, replies, attachments, membership changes and removal. Define the visible history when the audience grows. Keep the private entry and its contents intact. Do not automatically publish a private thread, even when the people share an assignment.

## Acceptance criteria

- [ ] An eligible creator can select participants and start a shared conversation that each participant can reopen with its audience visible.
- [ ] A person assigned to the same Bot but absent from the participant list cannot discover or join the thread by URL.
- [ ] An invited person who lacks shared permission receives no content, even after accepting a stale invitation.
- [ ] Adding a participant exposes no earlier messages or files outside the audience that received them. A new conversation can carry the expanded audience.
- [ ] Removing a participant blocks further reads and replies while the remaining participants keep their conversation.

## Verification

Use independent browser sessions for the creator, an invited teammate and an uninvited user of the same Bot. Exercise creation, reply, a forwarded link and membership changes. Compare persisted audiences and returned history, including an attachment. Run the affected group and topic tests and the owning smoke spec.

## Evidence

At `c52b74dd`, the API registers groups and topics separately. An additional Hermes session alone has no Novogent participant list.

## Notes

Granting a Bot permission alone must never add a person to an existing discussion. Recheck the audience at send time. If it changed during composition, preserve the draft for the sender without sending to new recipients.
