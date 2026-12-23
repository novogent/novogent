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
---

# Deliver notifications to a closed iPhone app

## Objective

An iPhone receives a Bot's message while the app is closed, and nobody between the server and the phone can read it.

## Scope

Choose who holds the Apple push key. A key shipped to every installation would let anyone send as Novogent, so the choice is between the Expo push service of ADR-018 and a small Novogent relay that forwards encrypted notes. Then build the sender, the Swift notification service extension that decrypts, and the action buttons. Amend ADR-018 with the result.

## Acceptance criteria

- [ ] ADR-018 names the sender, what it can see and its cost.
- [ ] A locked physical iPhone shows the decrypted text of a notification.
- [ ] The sender receives no readable content.
- [ ] A failed decryption shows a general text.

## Verification

Server tests for the sender, then a physical iPhone with the app closed, on mobile data. Real delivery needs authorization.

## Evidence

<!-- Actual results go here. -->

## Notes

Needs an Apple Developer account and a physical iPhone. The Expo route also needs an Expo project, which development does not use.
