---
schemaVersion: 1
status: done
priority: normal
owner: null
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
  - at: 2026-12-21T09:41:36.171Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-21T09:41:36.422Z
    actor: codex-01a295ba-f371-73b0-8403-a319d8fa0db7
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Keep chats and live requests with their Bot

## Objective

Keep every conversation, live turn, and question tied to its Bot while a person switches machines, disconnects, or resumes on a second client.

## Scope

Own `bots` conversation operations, `topics`, `pins`, `lookout`, `packages/api/src/live/` chat streams, `packages/core/src/chat`, the web composer, and chat and topic screens. Preserve exact-title Bot Chat lookup on every open. Scope history, pagination, search, pins, branches, rename, archive, shared message pins, summaries, and export to the intended profile and stored topic. Include reactions, approvals, remembered answers, ask-first, side questions, tool steps, files, commands, goals, background requests, and processes.

Carry send, resend, queue, edit, send now, withdraw, interrupt, steer, redirect, and helper cancellation through reconnects. Subscribe before loading history. Match events, prompts, replies, and drafts by company, Bot, conversation, and submission. Keep one person's lookout notes private.

## Acceptance criteria

- [x] Concurrent opens find exactly one Bot Chat per profile, including identical titles on other homes.
- [x] A lost acknowledgement cannot send a prompt twice or apply an answer to a namesake.
- [x] History after reconnect agrees with the rendered live turn, queued work, and outstanding questions.
- [x] Search opens the exact matching topic and export includes only the selected chat.

## Verification

Drive real chat and topic routes with colliding local IDs. Drop a connection during a turn, reconnect two clients, then edit queued work and stop a helper. Inspect stored messages, the shared reducer, export contents, and absence of events in the other chat. Exercise the chat smoke specs and the real gateway contract.

## Evidence

- In ba22878b the primary checks the binding before and after each conversation action and stream. A question has a single-use answer handle. Two simultaneous opens, history, topics, two subscribers and disconnect passed `pnpm hermes:contract:multi`.
- With two real development Hermes homes and a fake model over TLS on one Mac, the companion's Ada streamed a topic, disconnected, and returned to two clients. Retrying the same submission returned its receipt. Both clients saw the edited queue and stored history had one original and one edited message. Search found the topic, pin, rename, export and archive stayed there, and the primary Ada had neither event nor message.
- 77 API, three shared client and four server tests passed. The API, server, core, web and translation type checks passed. Of 20 selected web smoke cases, 18 passed initially, including helper and foreground cancellation, approvals and recovery. Both remaining cases passed on the focused rerun after 06e7f317. The real gateway contract passed on Hermes 1.0.7.

## Notes

Hermes owns the chat and its durable history. Do not persist a runtime session as identity or replay a write solely because a client lost the stream.

Submission receipts have a bounded lifetime in the live process. After a restart, inspect Hermes history before a new send. This test used two homes on the same machine. Native apps and a second physical host were not exercised.
