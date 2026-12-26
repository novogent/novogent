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
  - at: 2026-12-24T15:27:07.748Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-26T09:24:31.774Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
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
- [x] An update that restarts the server ends with the app connected again and the result shown.
- [ ] A step that cannot run on a phone names the place where it can.
- [ ] Changing the outside address does not leave the phone without a way back.
- [ ] Only an owner can open these pages.

## Verification

Native specs on both systems against the isolated stack, including a server restart, an address change and a member account. Restore is tested on a disposable workspace only.

## Evidence

2026-12-24, local runtime on a simulated iPhone, iPad and Android phone against the isolated stack with the fake model. The full `pnpm smoke:native` run from a clean build passed 59 of 63; the four failures were faults of two specs, which passed on all their devices after the correction. The recordings of these runs are not kept.

Proven: `server`: its state, logs, backups, access, memory, local models and moving are read. `updates` and `versions` cover the phone app's own code.

2026-12-26: `moving` passed on the iPhone simulator, as it had on Android: an update started on the phone restarts the real test server, and the page then shows the version it installed. The update itself is played, because a test server is no installation. When the address in use goes away, the phone keeps its sign-in at the other one.

Not run yet: A restore and a changed outside address.

## Notes

No page gives a terminal, under ADR-013.
