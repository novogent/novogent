---
schemaVersion: 1
status: ready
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
---

# Open a separate conversation for each person and Bot

## Objective

Give each eligible person a private entry into a Bot's chat that opens the same history on every device and never reuses a teammate's session.

## Scope

Preserve the unique canonical `Bot Chat` found by exact title in [Hermes chats](../../../packages/hermes/src/chats.ts). Retain the verified sole owner's entry where its history belongs to that person. Use separate Hermes sessions for other private conversations and additional topics. Bind each to the verified company, Bot and person in Novogent. Keep session IDs internal to conversation resolution.

Update routing, history, topic lists, pins, answers, cancellation, attachments and [the shared chat client](../../../packages/core/src/react/use-bot-chat.ts). Connect web and desktop entry, resume and errors. Enforce profile eligibility before the first turn and on subsequent access.

## Acceptance criteria

- [ ] Two people opening the same Bot arrive in different personal sessions and each resumes only their own history after reload.
- [ ] Concurrent first opens by the same person converge on one conversation without creating a second canonical Bot Chat.
- [ ] A copied topic or session reference cannot reveal a title, load messages, modify pins, answer a question or stop another user's turn.
- [ ] A private topic stays outside shared listings and remains private when an owner or manager changes.
- [ ] An ambiguous old conversation stays inaccessible through the personal entry. A verified solo history still opens after the change.

## Verification

Drive `chat.spec.ts` with independent accounts and concurrent first opens. Inspect conversation bindings, actual session resolution and chat history on the development gateway. Exercise a copied reference and a wrong-home binding in API tests. Run `pnpm db:check` and the Hermes contract for affected storage or adapter changes.

## Evidence

At `c52b74dd`, ADR-008 reserves one exact `Bot Chat` title per profile. `packages/hermes/src/chats.ts` distinguishes additional topics.

## Notes

Never attribute existing messages by display name, the latest sender or a new primary assignment. Preserve unresolved history without granting access to it. Reconcile interrupted session creation before retrying.
