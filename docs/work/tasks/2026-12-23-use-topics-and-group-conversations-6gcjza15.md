---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - wyfb7mu2
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:20:09.044Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:10.672Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:39.826Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-24T15:27:04.809Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T01:07:33.147Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T12:27:37.100Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T17:09:03.821Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
---

# Use topics and group conversations

## Objective

Side topics with a Bot and rooms with several people and Bots work as they do on the web.

## Scope

Cover the topic list, opening, naming, branching, archiving and search across chats, and groups with their members, mentions, turn order, unread marks and settings. Use the topic and group rules in `packages/core` and the shared chat view.

## Acceptance criteria

- [x] A topic opened on the phone appears on the web with the same history.
- [x] Branching from a message opens the new topic at that message.
- [x] Search finds a message in another topic and opens it there.
- [x] A group shows who wrote each message and only the people meant to read it can open it.
- [x] A person removed from a group loses the open conversation at once.

## Verification

Native specs on both systems with two people and two Bots, a branch, a cross-topic search and a removal while the group is open.

## Evidence

2026-12-25, local runtime on a simulated iPhone and a simulated Android phone against the isolated stack with the fake model. `pnpm smoke:native --all --ios --android` at 246263e2 passed 54 of 54, each of the 27 specs on both systems. The builds were made from that commit and reused earlier build output. The iPad last ran in full on 2026-12-24, before the latest fixes. The recordings of these runs are not kept.

Proven: `groups`: a conversation of two Bots started on the phone. `topics`: a topic opened on the phone is read by a second device with its message, a branch opens at its message, and the search opens a message in another topic. `companion`: a conversation of two people shows who wrote, and a person taken out loses it while it is open.

2026-12-25, one run on the iPhone simulator and one on the Android emulator, both passed and their pictures read: `companion`: every message stands under its writer's name. `member`: a person outside a group who opens its link finds no group there.

## Notes

Sharing rules are still being completed by the plan on Bot access. Read its current state before starting.
