---
schemaVersion: 1
status: done
priority: normal
owner: null
dependsOn: []
plan: 3hkwmryl
reason: null
history:
  - at: 2026-12-17T07:47:12.117Z
    actor: claude-code-26bc0508
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-17T07:47:19.773Z
    actor: claude-code-26bc0508
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-17T07:47:19.993Z
    actor: claude-code-26bc0508
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-17T09:57:40.109Z
    actor: claude-code-26bc0508
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T10:10:05.696Z
    actor: claude-code-26bc0508
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-17T10:10:05.868Z
    actor: claude-code-26bc0508
    action: transition
    from: in_progress
    to: done
    reason: null
  - at: 2026-12-17T14:07:10.866Z
    actor: claude-code-e07f53e4
    action: transition
    from: done
    to: ready
    reason: Restate the platform gap without attributing it to a person
  - at: 2026-12-17T14:07:11.510Z
    actor: claude-code-e07f53e4
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-17T14:07:23.988Z
    actor: claude-code-e07f53e4
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-17T14:07:24.577Z
    actor: claude-code-e07f53e4
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Branch a conversation into a new topic

## Objective

A person continues a conversation from any earlier message in a new topic of the same Bot, keeping the original as it was, so a different direction does not overwrite the Bot Chat.

## Scope

Included: a message action in the Bot Chat and in topics that branches through that message with Hermes's own branch; the new session is a topic under ADR-008 (a person's source, never titled `Bot Chat`, a title no other topic has) and opens at once; the original chat is unchanged.

Excluded: branching routine runs, messaging chats or group chats, and merging branches back.

## Acceptance criteria

- [x] Every message in a Bot Chat or topic offers to continue from it in a new topic.
- [x] The new topic holds the conversation up to that message and opens right away.
- [x] The new topic's title is unique among the Bot's topics and is never `Bot Chat`.
- [x] The original conversation keeps every message it had.
- [x] The new topic appears in the Bot's topic list for everyone who can open the Bot.
- [x] Every new string exists in Turkish and English, and the action passes the accessibility scan in light and dark.

## Verification

The Hermes-first check confirms `session.branch` on the shared gateway of the development Hermes and that its result is a topic under `packages/hermes/src/chats.ts`. `pnpm hermes:contract` gains a branch step: branch a topic through a message, open it under its own id, find the earlier messages in it and none after the branch point, and find the original unchanged. A smoke spec branches from a message and lands in the new topic, at 390 px in Turkish with the accessibility scan in light and dark.

## Evidence

Commits: 1bfaada (the capability), f5d7368 (one owner for a chat's `session.mutate`, which the branch needs fenced by the execution generation).

- The Hermes-first check: the shared gateway of Hermes 1.0.5 refuses `session.branch` (`-32601`) and `session.create`'s `messages`, and serves the `branch` operation of `session.mutate`; the topic it makes passes `isTopicRow`.
- `pnpm hermes:contract` against the development Hermes with the fake model: the Bot Chat branches from a reply, the topic is listed and its last message is that reply, the Bot Chat keeps its last row, a second branch takes another id and a "#n" title, and a row the chat lacks is refused as `NoSuchMessage`.
- `pnpm smoke branch.spec.ts` passes: the keyboard continues from a reply, the page lands in the new topic holding that reply and not the later message, the topic is listed under the reply's title, the Bot Chat keeps both messages, a second branch is numbered, and the action and the topic pass the accessibility scan in light and dark at 390 px in Turkish.
- `pnpm --filter @novogent/hermes test` 58 pass (the branch title); `check-types` for `@novogent/hermes`, `@novogent/api` and `web`; `pnpm lint`.
- The mutation owner's rewind and summary ran once against the development Hermes on a throwaway topic.

Gaps: iOS and Android are not built (web and desktop only); the desktop shell shows the same web pages and has no run of its own here. A branch while the chat is answering is refused by Hermes and said as such (`CHAT_BUSY`), a state no run reaches on demand.

## Notes

ADR-008 owns what a topic is; the topics router owns listing and titles.
