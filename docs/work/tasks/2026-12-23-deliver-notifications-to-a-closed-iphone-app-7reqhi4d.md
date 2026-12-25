---
schemaVersion: 1
status: draft
priority: normal
owner: null
dependsOn: []
plan: jqcv8idx
reason: null
history:
  - at: 2026-12-23T19:20:26.263Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:27.803Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-25T17:48:40.366Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
---

# Deliver notifications to a closed iPhone app

## Objective

An iPhone receives a Bot's message while the app is closed, and nobody between the server and the phone can read it.

## Scope

Choose who holds the Apple push key. A key shipped to every installation would let anyone send as Novogent, so the choice is between the Expo push service of ADR-018 and a small Novogent relay that forwards encrypted notes. Then build the sender, the Swift notification service extension that decrypts, and the action buttons. Amend ADR-018 with the result.

## Acceptance criteria

- [x] ADR-018 names the sender, what it can see and its cost.
- [ ] A locked physical iPhone shows the decrypted text of a notification.
- [x] The sender receives no readable content.
- [ ] A failed decryption shows a general text.

## Verification

Server tests for the sender, then a physical iPhone with the app closed, on mobile data. Real delivery needs authorization.

## Evidence

2026-12-25. The relay is `apps/relay` (b0cbe51e), the iPhone's sign-up and extension are 1bbc09c9 and 6cf5b99c.

- ADR-018 names the relay, what it sees and its cost.
- The relay gets the note as the server encrypted it, and only the phone has the keys. Its five tests pass, a wrong signer refused among them. The extension's decryption opens the example of RFC 8291 and refuses a changed note, run on a Mac.
- Apple took the push key in its development and production services: a note for a phone that does not exist came back as gone.
- A physical iPhone signed up at an installation, and Apple accepted one note for it. Nobody has confirmed yet what the locked phone showed.

Open: the text on a locked iPhone, the general text there after a failed decryption, the buttons, and the native version, which rises together with the next native change.

## Notes

Needs a physical iPhone and a build made with `NOVOGENT_RELAY` (apps/relay/README.md).
