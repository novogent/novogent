---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn: []
plan: 3hkwmryl
reason: null
history:
  - at: 2026-12-17T07:47:12.895Z
    actor: claude-code-26bc0508
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-17T07:47:22.514Z
    actor: claude-code-26bc0508
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-17T07:47:22.746Z
    actor: claude-code-26bc0508
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-17T11:23:07.581Z
    actor: claude-code-26bc0508
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T11:55:28.338Z
    actor: claude-code-26bc0508
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-17T11:55:29.595Z
    actor: claude-code-26bc0508
    action: transition
    from: in_progress
    to: done
    reason: null
  - at: 2026-12-17T14:07:30.053Z
    actor: claude-code-e07f53e4
    action: transition
    from: done
    to: ready
    reason: Restate the platform gap without attributing it to a person
  - at: 2026-12-17T14:07:30.882Z
    actor: claude-code-e07f53e4
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-17T14:07:31.781Z
    actor: claude-code-e07f53e4
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T14:07:32.453Z
    actor: claude-code-e07f53e4
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Queued messages and background requests

## Objective

A person manages what waits for a busy Bot (edits a queued message, sends it into the running turn now, or removes it) and asks a Bot for something in the background, getting the result back in the chat without holding up the conversation.

## Scope

Included: editing and steering queued messages with Hermes's queue methods, beside the removal Novogent has; a background request from the composer that runs in its own session and reports back to the chat when done, with its progress visible while it runs.

Excluded: reordering the queue and background requests across Bots.

## Acceptance criteria

- [x] A queued message can be edited before it is sent, and the edit is what the Bot receives.
- [x] A queued message can be sent into the running turn at once.
- [x] A person can send a request to run in the background; the chat stays free for other messages.
- [x] The background request shows that it is running and its result arrives in the chat when it finishes.
- [x] A background request that fails says so in the chat.
- [x] Every new string exists in Turkish and English, and the composer passes the accessibility scan in light and dark.

## Verification

The Hermes-first check confirms `prompt.replace_queued`, `prompt.steer_queued` and `prompt.background` with its completion event on the shared gateway of the development Hermes. `pnpm hermes:contract` gains steps for editing a queued message and for a background request's result. API tests cover each procedure and a refused edit. A smoke spec edits a queued message and runs a background request, at 390 px in Turkish with the accessibility scan in light and dark.

## Evidence

- Hermes-first check (Hermes 1.0.5, development Hermes, bora): `prompt.background` is served, returns a `bg_` task id and answers the chat with `background.complete`; Hermes sends nothing while it runs, and a failure arrives as `text: "error: ..."`. `prompt.replace_queued` and `prompt.steer_queued` exist but refuse every Novogent chat with `unsupported_control`: Hermes serves them only for a queued row whose session's stored source is interactive, and the gateway stores Novogent's chats as `local` after their first turn. The edit and send-now are therefore composed from served verbs: `prompt.cancel`, then a queued `prompt.submit` (edit) or `session.steer` (send now), the take-back first so a message never runs twice.
- `pnpm hermes:contract` passed against the development Hermes with the fake model: the refusal of `prompt.replace_queued` on a Novogent chat, a queued message taken back and queued again with new text as the only one waiting, the edit taken back and steered into the running turn with the queue left empty, and a background request whose `background.complete` holds the request (`bg_c28d83 answered "Fake reply: contract background"`).
- `pnpm --filter @novogent/api test`: 349 pass, including the router test for editing and sending a queued message now, a message that already began (`taken: false`) and another person's message (`FORBIDDEN`), the router test for a background request running, failing with its reason and dismissed, and the live view test for a result that arrives before its request is recorded.
- `pnpm --filter @novogent/core test`: 380 pass, including the reducer tests for a background request (running, failed, resync) and for a queued message that stays while it leaves Hermes's queue and then takes its new id or state.
- `check-types` passed for `@novogent/hermes`, `@novogent/api`, `@novogent/core` and `web` (the one `web` error seen once was in another session's unfinished shell file and cleared when it finished); `pnpm validate` on the changed files passed; `oxfmt` clean.
- `pnpm smoke specs/smoke/chat-composer.spec.ts`: "a queued message is edited or sent into the reply now, and a request done in the background answers in its own card" passed (edit in the field, the edit queued once, send now steered once, the card running then answered, seen from another page, its link opening the work's session, dismissed and still closed after a reload), with the card scanned at 390 px in Turkish in light and dark; "while the Bot works, the menu beside send offers the three ways and the background" passed with the background item disabled while files wait; the existing take-back tests ("the Bot page sets what Enter does while a reply is written", "a message queued behind the reply ... can be taken back") passed after the change to how a message leaves the queue, the queued row with Edit and Send now scanned at 390 px in Turkish in light and dark.
- Named gaps: the failed state of a background card is reached in the API and reducer tests, not in a browser (the fake model has no failing scenario); iOS and Android are not built.

## Notes

Existing pieces: `bots.unqueue`, `bots.aside` (the side question) and the composer's busy ways in `apps/web/src/components/chat/composer.tsx`.

The background request's session is stored in the profile as an ordinary session (source `desktop`, no parent), so the topic list shows it; it stays a topic because it holds the work, and the card links to it. When the contract's refusal step fails, Hermes serves the dedicated queue verbs for Novogent's chats and `bots.editQueued` and `bots.sendQueuedNow` move to them.
