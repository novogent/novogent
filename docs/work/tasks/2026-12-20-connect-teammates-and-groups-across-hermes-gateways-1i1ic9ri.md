---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn:
  - h29yvbn8
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:37.404Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:31:44.433Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:57.939Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T10:43:22.403Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-21T12:25:02.686Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T12:25:02.917Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Connect teammates and groups across Hermes gateways

## Objective

Let Bots ask teammates on other homes for help and participate in the same group while every client is closed.

## Scope

Own `packages/hermes/src/groups.ts`, `teammates.ts`, `packages/api/src/company/teammates.ts`, `routers/groups.ts`, `live/group-live.ts`, group screens, and the plugin's teammate tools. Route canonical Bot Chat messages through Hermes peer support where verified. Preserve topic questions, role lookup, mentions, delivery receipts, limits on loops, and the distinction between an acknowledgement and a reply.

Use Hermes gateway-owned rooms with one durable owner and source-qualified seats. Verify peer grants, permitted content, renewal, and revocation without a desktop courier. Preserve setup, group names, membership, history, live turns, attachments within provider limits, approvals, stop, continue, retry, and removal. Make unavailable members and unsupported transfers explicit before submission.

## Acceptance criteria

- [x] A Bot reaches the selected namesake on another home from its main chat and from a topic.
- [x] A mixed group continues after the client disconnects and returns one ordered history when reopened.
- [x] A remote member losing contact cannot make the owner replay a completed turn.
- [x] A revoked peer cannot receive new work or use a previous person's authority.

## Verification

Use the installed gateway and fake model to complete a cross-host question and group turn. Close the client, interrupt the reply path, and check receipts and transcripts at both homes. Test ambiguous names, a missing peer capability, and an expired grant. Exercise the group UI and plugin path.

## Evidence

- Hermes 1.0.7 and the development model, two independent homes on one Mac over loopback TLS. The primary asked a namesake from Bot Chat and a topic. Only the addressed transcript held both questions with the verified sender. A real companion plugin callback returned the other Bot's answer. An ambiguous bare name was refused.
- With a persistent gateway and a separate loopback room listener, a mixed discussion finished while the client was absent. Submitting the same event after discarding its receipt preserved one user message and the ordered log. Removal revoked the route. An earlier removal during a live turn produced a pending Stop, now handled only after acknowledgement.
- The two-home contract passed roster, settings, simultaneous histories, topic and disconnect checks. 39 targeted API tests covered lost registration replies, missing capabilities, changed identities, author forgery and pending Stop. The group browser suite passed all eight scenarios.

## Notes

Prefer Hermes's own routing and delivery identities. A machine label is not an address. Preserve approval and budget rules for both sender and recipient.

A mixed room requires the native Hermes room link in addition to the company channel. Hosts without it remain usable for other work. The separate physical host is still reserved for final verification.
