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
  - at: 2026-12-23T19:20:10.772Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:12.267Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:40.140Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-24T15:27:05.212Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
---

# Notify a person on their phone

## Objective

A person hears from a Bot when it finishes or needs them, without the content passing readably through another company.

## Scope

Android: register the phone with the server's existing Web Push sender (`packages/api/src/push/web-push.ts`) through Google Play services, with the installation's own VAPID key and no Firebase project. The UnifiedPush embedded distributor is the candidate. Its documentation says a sender with VAPID needs no gateway, but does not say outright that no Firebase project is needed, so prove that first. Decrypt on the phone, and show a general text when that fails.

iPhone: without an Apple Developer account no server can wake a closed app. Show notifications while the app is connected, build the notification screens and actions, and test their handling with the simulator's local push command. Remote delivery belongs to the publishing plan.

Both: per-Bot levels, quiet hours, hidden content, badge, grouping, answer buttons, presence and opening the exact conversation. Reuse the existing settings and registration rules.

## Acceptance criteria

- [ ] A closed Android app receives an encrypted notification from the development server with no Firebase project or added relay.
- [x] The push service receives no readable content.
- [ ] An answer button completes a card without opening the app, once.
- [ ] Opening a notification reaches the right workspace, Bot and topic, or explains that it is gone.
- [ ] Quiet hours, hidden content and per-Bot levels hold on the phone.
- [ ] Signing out or closing the phone from another device ends its notifications.
- [ ] Settings on an iPhone says that notifications arrive only while the app is open.

## Verification

First a small proof on an Android emulator with Google Play. If it needs a Firebase project, stop, record the evidence in ADR-018 and choose between a connection kept open by an Android foreground service and a Firebase project. Then server tests for registration, refusal and removal, and native specs on both systems.

## Evidence

2026-12-24, local runtime on a simulated iPhone, iPad and Android phone against the isolated stack with the fake model. The full `pnpm smoke:native` run from a clean build passed 59 of 63; the four failures were faults of two specs, which passed on all their devices after the correction. The recordings of these runs are not kept.

Proven: `packages/api/src/push/web-push.test.ts` reads a push back only with the phone's key and matches the example of RFC 8291. One real push from the development server reached the Android emulator with no Firebase project: it was shown, stayed until its chat was read, and opened the reply. `push`: the offer after a first reply and its answer.

Not run yet: An answer button, quiet hours, levels per Bot and the end of notes after a sign-out on a phone.

## Notes

Real delivery through Google's service needs authorization for that action, even to an emulator. The alternative of a connection kept open costs battery and shows a permanent notification.
