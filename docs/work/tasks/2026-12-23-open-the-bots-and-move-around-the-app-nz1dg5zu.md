---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - t8h17i58
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:20:00.269Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:01.802Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:38.290Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-24T15:27:01.084Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T01:07:31.140Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T12:27:36.108Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T16:26:19.129Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
---

# Open the Bots and move around the app

## Objective

The app opens on the person's Bots and reaches every part of the workspace from there.

## Scope

Build the roster with faces, states, sections, unread marks and search, the four phone tabs with their counts, More, the workspace and account menu, the command search, and the person's own menu order. On an iPad use the wide arrangement with the list beside the open page, including rotation and split screen. Store the chat list on the phone without message text, and draw it before the server answers.

Handle links that open a page in the app from a browser, a notification or another app. A link to another workspace switches to it or explains why it cannot.

## Acceptance criteria

- [x] The stored list draws without a connection and says that the workspace cannot be reached.
- [ ] A Bot's state and unread mark change while the list is open.
- [ ] Every page of the workspace the person may open is reachable from the tabs, More or search.
- [ ] An iPad shows the list beside the page, and keeps the place when it rotates or splits.
- [x] The stored list holds no message text.

## Verification

Native specs on iPhone, iPad and Android for the roster, tabs, search, menu order, an offline start and a link into a second workspace. Read the app's stored files after a conversation.

## Evidence

2026-12-25, local runtime on a simulated iPhone and a simulated Android phone against the isolated stack with the fake model. `pnpm smoke:native --all --ios --android` at 246263e2 passed 54 of 54, each of the 27 specs on both systems. The builds were made from that commit and reused earlier build output. The iPad last ran in full on 2026-12-24, before the latest fixes. The recordings of these runs are not kept.

Proven: `groups` and `settings`: the search, links from outside, a link into an unknown workspace, the menu order, and the iPad's list beside the page. `network`: a start without a connection draws the stored list and says that the phone is offline. `asks`: a chat pinned and let go.

Not run yet: A rotated or split iPad, and a look at the stored files.

By hand on the iPhone simulator, 2026-12-25, a build of d910de96 with no server running: the stored list of two workspaces was read, and the last message of every Bot in it is without its words.

## Notes

Follow the phone tabs and page frame in the design system. The menu a person arranged on the web is the same menu here.
