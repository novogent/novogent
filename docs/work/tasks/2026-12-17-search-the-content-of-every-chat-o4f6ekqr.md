---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn: []
plan: 3hkwmryl
reason: null
history:
  - at: 2026-12-17T07:47:12.234Z
    actor: claude-code-26bc0508
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-17T07:47:20.262Z
    actor: claude-code-26bc0508
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-17T07:47:20.487Z
    actor: claude-code-26bc0508
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-17T10:10:06.027Z
    actor: claude-code-26bc0508
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T10:27:10.716Z
    actor: claude-code-26bc0508
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-17T10:27:10.888Z
    actor: claude-code-26bc0508
    action: transition
    from: in_progress
    to: done
    reason: null
  - at: 2026-12-17T10:29:20.754Z
    actor: claude-code-26bc0508
    action: transition
    from: done
    to: ready
    reason: Its evidence named a gap a later commit closed; reopened to record that.
  - at: 2026-12-17T10:29:23.937Z
    actor: claude-code-26bc0508
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-17T10:29:24.113Z
    actor: claude-code-26bc0508
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T10:29:24.290Z
    actor: claude-code-26bc0508
    action: transition
    from: in_progress
    to: done
    reason: null
  - at: 2026-12-17T14:07:34.087Z
    actor: claude-code-e07f53e4
    action: transition
    from: done
    to: ready
    reason: Restate the platform gap without attributing it to a person
  - at: 2026-12-17T14:07:35.034Z
    actor: claude-code-e07f53e4
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-17T14:07:35.666Z
    actor: claude-code-e07f53e4
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T14:07:36.171Z
    actor: claude-code-e07f53e4
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Search the content of every chat

## Objective

A person finds a message by its words in any Bot Chat or topic they can open, from the search Novogent already has, and lands on that chat.

## Scope

Included: content search through Hermes's session search, limited to the Bot Chats and topics of the Bots the person can open; results with the Bot, the chat and a snippet around the match; opening the chat from a result.

Excluded: routine runs, messaging chats and group chats in the results, and searching files.

## Acceptance criteria

- [x] Typing in the search finds messages by their words across the Bot Chats and topics the person can open.
- [x] A result names the Bot and the chat and shows the words around the match.
- [x] Choosing a result opens that chat.
- [x] A person never gets results from a Bot they cannot open; the API refuses to return them.
- [x] No result is shown from a routine run, a messaging chat or a group chat.
- [x] Every new string exists in Turkish and English, and the search passes the accessibility scan in light and dark.

## Verification

The Hermes-first check confirms `/api/sessions/search` (or its gateway equivalent) and its profile scoping on the development Hermes. API tests cover matches, the access limit with a Bot the person cannot open, and exclusion of non-topic sessions. A smoke spec searches for a message the run sent and opens the chat from the result, at 390 px in Turkish with the accessibility scan in light and dark.

## Evidence

Commit: ca77ab1.

- The Hermes-first check: Hermes 1.0.5's `/api/sessions/search` searches every conversation of a profile with one passage per conversation and takes `sources`; Novogent asks for the sources a person's chats are made from and keeps the Bot Chat and the topics with `isTopicRow`.
- `pnpm hermes:contract` against the development Hermes with the fake model: the Bot Chat is found by a word just sent to it and an archived topic by the words only its title has.
- `pnpm --filter @novogent/hermes test` (59 pass): a search keeps the Bot Chat and two topics, one untitled, and leaves a routine run and a messaging chat out, and it asks Hermes for a person's sources only.
- `pnpm smoke roster.spec.ts -g "search finds"`: at 390 px a word sent to ada's Bot Chat and to a topic of ada is found twice, the topic's result carries its title and opens the topic on that message; the accessibility scan in light and dark runs on the search state. `pnpm smoke palette.spec.ts -g "chat passages"` still lands a Bot Chat passage on its message.
- `check-types` for `@novogent/api`, `@novogent/core` and `web`; `pnpm --filter @novogent/api test` 338 pass; `pnpm --filter @novogent/core test` 376 pass; `pnpm lint`.

The access limit: Novogent has no per-person Bot access, so every signed-in person opens every Bot; `roster.search` stays a protected procedure (a caller without a session is refused before Hermes, covered by the roster router test) and searches only the Bots the roster lists. No new strings: the chat names are `topics.main` and a topic's title or `topics.untitled`, both in Turkish and English.

A branch nobody opened dropped out of Hermes's listings, so its search result opened nothing; c6a3815 holds every new branch open, and the contract shows its branches still listed after the run.

Gaps: iOS and Android are not built (web and desktop only).

## Notes

The command palette (`apps/web/src/components/palette`) searches Bots, chats and routines by name today.
