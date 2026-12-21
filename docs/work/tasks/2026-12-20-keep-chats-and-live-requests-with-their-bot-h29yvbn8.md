---
schemaVersion: 1
status: in_progress
priority: normal
owner: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
dependsOn:
  - ye2ewv1u
plan: d2ggkyjt
reason: null
history:
  - at: 2026-12-20T23:26:36.485Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-20T23:31:03.348Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:29.573Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-20T23:35:57.363Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-21T08:53:32.311Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: ready
    to: in_progress
    reason: null
---

# Keep chats and live requests with their Bot

## Objective

Keep every conversation, live turn, and question tied to its Bot while a person switches machines, disconnects, or resumes on a second client.

## Scope

Own `bots` conversation operations, `topics`, `pins`, `lookout`, `packages/api/src/live/` chat streams, `packages/core/src/chat`, the web composer, and chat and topic screens. Preserve exact-title Bot Chat lookup on every open. Scope history, pagination, search, pins, branches, rename, archive, shared message pins, summaries, and export to the intended profile and stored topic. Include reactions, approvals, remembered answers, ask-first, side questions, tool steps, files, commands, goals, background requests, and processes.

Carry send, resend, queue, edit, send now, withdraw, interrupt, steer, redirect, and helper cancellation through reconnects. Subscribe before loading history. Match events, prompts, replies, and drafts by company, Bot, conversation, and submission. Keep one person's lookout notes private.

## Acceptance criteria

- [ ] Concurrent opens find exactly one Bot Chat per profile, including identical titles on other homes.
- [ ] A lost acknowledgement cannot send a prompt twice or apply an answer to a namesake.
- [ ] History after reconnect agrees with the rendered live turn, queued work, and outstanding questions.
- [ ] Search opens the exact matching topic and export includes only the selected chat.

## Verification

Drive real chat and topic routes with colliding local IDs. Drop a connection during a turn, reconnect two clients, then edit queued work and stop a helper. Inspect stored messages, the shared reducer, export contents, and absence of events in the other chat. Exercise the chat smoke specs and the real gateway contract.

## Evidence

## Notes

Hermes owns the chat and its durable history. Do not persist a runtime session as identity or replay a write solely because a client lost the stream.
