---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - 1sf7cili
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:26:58.933Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:27:00.568Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:27:07.425Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
---

# Update the app without a new build

## Objective

Almost every change to the phone app reaches people as code from their own server. A new native build, and later a new store release, is needed only when the native part itself changes.

## Scope

Use `expo-updates` with the server as its source. A release of Novogent carries the app's compiled code and pictures for both systems, with a manifest signed by the publisher's certificate. The server hosts those files and cannot change them. The app checks the signature, keeps the code built into it as a way back, and returns to the last good version by itself after a crash at start.

A small native module gives `expo-updates` the address of the paired server before it starts, through the configuration call the library offers to native apps. Do not use `disableAntiBrickingMeasures`. With several workspaces, take the update from the server with the newest release. Apply it when the app next opens, or at once when the server requires it.

Record the native part's version and its fingerprint in the repository. A check refuses a native change that nobody marked as one. Hold the publisher's private key outside the repository and generate a throwaway pair for tests.

## Acceptance criteria

- [ ] A changed screen reaches an installed release build on both systems from the paired server, without a new build.
- [ ] An unsigned, altered or wrongly signed update is refused, and the app keeps running its current code.
- [ ] An update that crashes at start is left behind on the next start.
- [ ] A server with an older release never replaces newer code in the app.
- [ ] A build whose native part does not match receives no update and says so where it matters.
- [ ] A change of a native dependency, permission or plugin fails the check until the native version is raised.
- [ ] The released package holds the app's code, and its size is recorded.

## Verification

Release builds on an iPhone simulator and an Android emulator against the isolated stack: update, restart, bad signature, altered file, crashing update, an older server and an unreachable server. Server tests for each answer of the protocol. Tests for the fingerprint check with one accepted and one refused change.

## Evidence

<!-- Actual results go here. -->

## Notes

Source review of `expo-updates` 58.0.25: asset addresses in a manifest may be relative and are resolved against the update address, so one signed manifest serves every company. After the update address changes, the library accepts an update whatever its age, so the app changes the address only for a newer release.
