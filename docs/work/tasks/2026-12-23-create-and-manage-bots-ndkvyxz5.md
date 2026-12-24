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
  - at: 2026-12-23T19:20:15.844Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:17.544Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:41.069Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-24T15:27:06.135Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
---

# Create and manage Bots

## Objective

Whoever may manage a Bot can do so completely from the phone.

## Scope

Build the Bot page with about, abilities, connections, messaging, memory, passwords, rules, actions and settings, the avatar editor, creating a Bot, bringing one in from a link and removing one. Connection sign-ins open the system browser and return to the app. Pairing a messaging service by QR shows the code large enough for a second device, or saves it.

## Acceptance criteria

- [x] A Bot created on the phone answers its first message.
- [ ] Each Bot page saves the same change the web page saves, with its record and undo.
- [ ] A connection's sign-in returns to the page that started it.
- [x] A person who may only talk with the Bot sees no management page.
- [ ] A saved password is never shown or sent back to the phone.

## Verification

Native specs on both systems for creating a Bot, one change on each page, a connection against the fixture service, and an account that may only message.

## Evidence

2026-12-24, local runtime on a simulated iPhone, iPad and Android phone against the isolated stack with the fake model. The full `pnpm smoke:native` run from a clean build passed 59 of 63; the four failures were faults of two specs, which passed on all their devices after the correction. The recordings of these runs are not kept.

Proven: `bots`: a Bot made on the phone answers its first message and is deleted. `abilities`: know-how and a login added. `member`: an account that may only write to one Bot sees no page of its management.

Not run yet: A change on every page with its undo, and a connection's sign-in.

## Notes

The computer page belongs to the voice and screen task.
