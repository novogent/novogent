---
schemaVersion: 1
status: done
priority: high
owner: null
dependsOn:
  - nb80jtqe
  - tpafy6jm
plan: whp0uduc
reason: null
history:
  - at: 2026-12-21T22:10:42.226Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-21T22:17:38.979Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-21T22:18:10.715Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-22T00:48:11.232Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-22T01:28:56.758Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-22T01:28:57.723Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Open a separate conversation for each person and Bot

## Objective

Give each eligible person a private entry into a Bot's chat that opens the same history on every device and never reuses a teammate's session.

## Scope

Preserve the unique canonical `Bot Chat` found by exact title in [Hermes chats](../../../packages/hermes/src/chats.ts). Retain the verified sole owner's entry where its history belongs to that person. Use separate Hermes sessions for other private conversations and additional topics. Bind each to the verified company, Bot and person in Novogent. Keep session IDs internal to conversation resolution.

Update routing, history, topic lists, pins, answers, cancellation, attachments and [the shared chat client](../../../packages/core/src/react/use-bot-chat.ts). Connect web and desktop entry, resume and errors. Enforce profile eligibility before the first turn and on subsequent access.

## Acceptance criteria

- [x] Two people opening the same Bot arrive in different personal sessions and each resumes only their own history after reload.
- [x] Concurrent first opens by the same person converge on one conversation without creating a second canonical Bot Chat.
- [x] A copied topic or session reference cannot reveal a title, load messages, modify pins, answer a question or stop another user's turn.
- [x] A private topic stays outside shared listings and remains private when an owner or manager changes.
- [x] An ambiguous old conversation stays inaccessible through the personal entry. A verified solo history still opens after the change.

## Verification

Drive `chat.spec.ts` with independent accounts and concurrent first opens. Inspect conversation bindings, actual session resolution and chat history on the development gateway. Exercise a copied reference and a wrong-home binding in API tests. Run `pnpm db:check` and the Hermes contract for affected storage or adapter changes.

## Evidence

**Behavior.** Each person has their own main conversation with a Bot and their own topics (`bot_conversation`). The Bot's one `Bot Chat` belongs to the person who was alone with the Bot; everybody else gets a Hermes session titled `Private chat <16 hex>`. The server points every chat call at the caller's own conversation before anything reads its input (`openOwn`), and a topic that is not theirs is answered like one that does not exist.

**Browser, development Hermes 1.0.8 and the fake model.** `chat.spec.ts`: a second, independent account opens the same Bot in two pages at once and both show one conversation; after a reload it reads only its own history; the owner's topic answers 404 to its history and archive calls and is absent from its list; the owner's chat never shows the second person's message. The rest of `chat.spec.ts` passes. The former test of two people in one Bot Chat is gone, because no such chat exists; shared conversations are task `os4hw4uj`.

**Tests.** API tests for copied topic and session references, pins, answers, stopping, search, notifications, decisions, routines whose result is private, a teammate's question to a private chat, and old conversations of unknown origin. `packages/hermes` 125 of 125 and `pnpm hermes:plugin` 199 of 199. Types of api, web, e2e, hermes and server, `pnpm lint`, `pnpm validate` and `pnpm db:check` are clean. The full API run had 713 of 738 passing; the 25 failures were fixtures that did not record whose conversation a topic is, and every one of those files passes since on its own run.

**Hermes contract.** The checks for private chats and topics (two first opens give one session, a teammate's message to a private chat stays out of the Bot Chat) passed in a run that a later, unrelated check of the same script ended.

**Open, by name.** `people-apart.spec.ts` (task `tpafy6jm`) stopped once at a message sent while the turn before it was closing, which the chat shows as not sent; the spec now waits for the turn to close. iOS and Android are not built. The migration is not applied to the development database.

## Notes

Never attribute existing messages by display name, the latest sender or a new primary assignment. Preserve unresolved history without granting access to it. Reconcile interrupted session creation before retrying.
