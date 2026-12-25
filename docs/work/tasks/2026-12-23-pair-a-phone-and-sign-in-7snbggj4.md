---
schemaVersion: 1
status: in_progress
priority: high
owner: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
dependsOn:
  - yvl84ory
  - 1sf7cili
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:19:56.690Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:19:58.379Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:37.672Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-24T00:18:49.741Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-24T15:19:46.259Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-25T13:38:20.433Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: in_progress
    to: ready
    reason: The iPad, tablets, physical phones and VoiceOver leave the scope, and only specs a change reaches run again.
  - at: 2026-12-25T13:38:22.739Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: ready
    to: in_progress
    reason: null
---

# Pair a phone and sign in

## Objective

A person opens the app, scans a code or types an address, signs in and stays signed in, with no technical knowledge.

## Scope

Cover the first screen, QR scan with the camera, typed address, opening a pairing link, sign-in through the system browser with a passkey or password, accepting an invitation, sign-out and several workspaces side by side. The pairing code is made on a signed-in device or the installation page, works once, expires, and carries the local and outside addresses. Use the local address on the same network and the outside one elsewhere, after checking that both are the same installation.

Extend the device code flow in `packages/auth/src/desktop.ts` to a phone client. Its session reaches secure storage and no script or log. Add the app lock with Face ID, Touch ID or fingerprint, and the phone in the device list. Replace the build-time server address. Remove `privateData` once the scaffold no longer calls it.

## Acceptance criteria

- [ ] A new phone goes from a scanned code to the signed-in home screen without typing an address.
- [ ] A pairing code that expired, was used or belongs to another installation is refused with a plain explanation.
- [x] Two workspaces keep separate sessions, and signing out of one leaves the other signed in.
- [ ] Closing the phone from another device signs it out on its next contact and clears its stored list.
- [x] Plain HTTP to a public address is refused before any credential is sent.
- [x] The app lock hides content in the app switcher and asks again after the app returns.

## Verification

API and auth tests for the pairing code's single use, expiry and rate limit. Native specs on both systems for pairing, password sign-in, invitation, two workspaces, remote close and refusal of a public HTTP address. Use the simulators' enrolled biometrics for the lock. Inspect secure storage and server logs for the token.

## Evidence

2026-12-24, local runtime on a simulated iPhone, iPad and Android phone against the isolated stack with the fake model. The full `pnpm smoke:native` run from a clean build passed 59 of 63; the four failures were faults of two specs, which passed on all their devices after the correction. The recordings of these runs are not kept.

Proven: `signin` and `lock`: a pairing link signs in without typing and works once, a wrong and a right password, a plain HTTP address on the internet refused, two workspaces side by side with one signed out, a session closed from another device, and the lock at a start, a return and in the app switcher. `packages/core/src/security/pairing-link.test.ts` covers links that are refused.

Not run yet: The phone's camera reading a code (the specs open the link), an expired code on a phone, and a look at the stored list after a remote close.

## Notes

Simulators have no useful camera, so test the scanner through the pairing link and name the camera as a device gap. Confirm that the iOS local network exception covers private IP addresses.
