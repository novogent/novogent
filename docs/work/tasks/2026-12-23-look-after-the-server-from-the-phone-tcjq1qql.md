---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - 47urwijw
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:20:22.889Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:24.445Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:42.322Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
---

# Look after the server from the phone

## Objective

An owner away from the computer can see whether the server is healthy and act on it.

## Scope

Build server health, Hermes and Novogent updates, connected machines, backups, logs, changes, local models, the memory service, remote access and moving a workspace. A step that needs the server's own computer says so and sends the link there. Changing remote access warns when it will cut off this phone, and the app finds the new address by itself where it can.

## Acceptance criteria

- [ ] Health, updates and backups show the server's real state and start the same actions as the web.
- [ ] An update that restarts the server ends with the app connected again and the result shown.
- [ ] A step that cannot run on a phone names the place where it can.
- [ ] Changing the outside address does not leave the phone without a way back.
- [ ] Only an owner can open these pages.

## Verification

Native specs on both systems against the isolated stack, including a server restart, an address change and a member account. Restore is tested on a disposable workspace only.

## Evidence

<!-- Actual results go here. -->

## Notes

No page gives a terminal, under ADR-013.
