---
schemaVersion: 1
status: draft
priority: normal
owner: null
dependsOn:
  - 7reqhi4d
  - 6k6ap4ec
plan: jqcv8idx
reason: null
history:
  - at: 2026-12-23T19:20:31.211Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:32.746Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
---

# Release through TestFlight and Google Play

## Objective

People install Novogent from the App Store and Google Play.

## Scope

Open the Apple Developer and Google Play accounts, sign builds locally, and prepare the store pages in the released languages, privacy answers, age rating, screenshots and a public demo workspace for reviewers. Meet the store rules on deleting an account inside the app, consent before personal data goes to an outside AI service, and apps shown inside the app. Decide where the commercial license is explained, and keep its purchase out of the app until the payment rules are checked. Add the release steps to the operations reference.

## Acceptance criteria

- [ ] A TestFlight build and a Google Play test build install and pair with a server.
- [ ] A person can delete their account from inside the app.
- [ ] The app asks before personal data goes to an outside AI service, under a rule ADR-004 records.
- [ ] Both stores approve the app.
- [ ] A second release reaches phones through the documented steps.

## Verification

Installation from each store's test channel on physical phones, then the store's own review result. Publishing needs authorization each time.

## Evidence

<!-- Actual results go here. -->

## Notes

A personal Google Play account opened after 13 November 2023 must run a closed test with 12 people for 14 days in a row before release. The account holder enters all credentials.
