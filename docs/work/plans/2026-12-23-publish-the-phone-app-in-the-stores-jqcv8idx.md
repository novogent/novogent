---
schemaVersion: 1
status: draft
priority: normal
owner: null
dependsOn:
  - v18o39h1
reason: null
history:
  - at: 2026-12-23T19:20:26.111Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:36.141Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
---

# Publish the phone app in the stores

## Objective

People install Novogent from the App Store and Google Play, hear from their Bots while the app is closed, and keep a working app when their server updates.

## Scope

Accounts, signing, delivery to a closed iPhone app, compatibility between released versions, system extensions, store pages and review. The app itself belongs to the [app plan](2026-12-23-build-the-iphone-ipad-and-android-app-v18o39h1.md). Exclude selling anything inside the app.

## Delivery strategy

Open the Apple and Google accounts early, because their approval takes time that this work does not control. Then [deliver notifications to a closed iPhone app](../tasks/2026-12-23-deliver-notifications-to-a-closed-iphone-app-7reqhi4d.md) and [keep released apps working across server updates](../tasks/2026-12-23-keep-released-apps-working-across-server-updates-6k6ap4ec.md). [Add widgets, sharing and system shortcuts](../tasks/2026-12-23-add-widgets-sharing-and-system-shortcuts-yx7je78b.md) can run beside them. [Release through TestFlight and Google Play](../tasks/2026-12-23-release-through-testflight-and-google-play-9q6ufll5.md) comes last. A release that fails is replaced by a newer build, because a store cannot put an old one back on a phone.

## Acceptance criteria

- [ ] A person installs the app from each store and pairs it with their own server.
- [ ] A locked iPhone and a locked Android phone show a Bot's message.
- [ ] A server update leaves the previous store release working or tells the person to update.

## Verification

Physical phones on mobile data with builds from each store's channel. Simulator results do not count for delivery, signing or review.

## Evidence

<!-- Actual results go here. -->

## Notes

This plan stays in draft until an Apple Developer account and a Google Play account exist and the iPhone push sender is chosen.
