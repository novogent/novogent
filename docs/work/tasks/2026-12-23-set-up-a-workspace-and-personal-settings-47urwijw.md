---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - nz1dg5zu
  - ndkvyxz5
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:20:21.319Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:22.790Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:41.997Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-24T15:27:07.275Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T17:09:03.316Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
---

# Set up a workspace and personal settings

## Objective

A new owner can finish first setup on a phone, and each person can change their own settings there.

## Scope

Build the welcome flow after the installation exists, connecting a model with a sign-in or key, the starting point choice, and Settings for profile, look, language, time zone, menu, sign-in and security with devices and passkeys, models and accounts, company details, notifications and About. Passkeys are added in the system browser.

## Acceptance criteria

- [ ] A fresh installation goes from pairing to the main Bot's first answer on the phone.
- [ ] Language, look, time zone and menu order follow the person to the web and back.
- [x] The security page lists this phone and closes any other device.
- [ ] Connecting a model account returns to the app with the account ready.
- [x] A member sees only the settings that are theirs.

## Verification

Native specs on both systems from an empty database to the first reply with the fake model, one change on each settings page, and a member account.

## Evidence

2026-12-24, local runtime on a simulated iPhone, iPad and Android phone against the isolated stack with the fake model. The full `pnpm smoke:native` run from a clean build passed 59 of 63; the four failures were faults of two specs, which passed on all their devices after the correction. The recordings of these runs are not kept.

Proven: `settings` and `connect`: the account, the menu, notifications, an invitation's link and the first screen. `member`: a member's own pages.

2026-12-25, one run on the iPhone simulator and one on the Android emulator, both passed and their pictures read: `follows`: the security page names this phone among the devices, signs the others out and keeps its own sign-in, and the look set here is read on another device. `member`: Settings leaves out remote access and backups, and their pages, the logs and the transfer say that only an owner opens them.

Not run yet: A fresh installation up to the first answer, language, time zone and menu order that follow to the web, and a model account.

## Notes

The installation itself stays on the computer.
