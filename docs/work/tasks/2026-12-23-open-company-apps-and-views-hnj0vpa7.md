---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - lw378v0a
  - wtbdgqic
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:20:19.557Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:21.224Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:41.676Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
---

# Open company apps and views

## Objective

The apps and views Bots made for the company open and work in the phone app.

## Scope

Host company apps in an isolated WebView under ADR-028 with the shared bridge: records, files, prompts, asking a Bot, photo and recording capture, theme, language and safe areas. Show the app list, versions, problems and access. Draw views from `packages/core/src/company/views.ts`. The app's page never gets the session, the camera or another app's data.

## Acceptance criteria

- [ ] An app from the guide's template opens, saves a record and shows it on the web.
- [ ] Capture opens Novogent's own screen, and the page receives a file only after the person agrees.
- [ ] An app the person may not open is refused by the server.
- [ ] A page cannot leave its frame, read the session or reach another app's records.
- [ ] A newly published version replaces the open page without losing what the person typed unsaved, or warns first.

## Verification

Native specs on both systems with the template app and a hostile app that tries each forbidden path. Run the bridge tests for every client.

## Evidence

<!-- Actual results go here. -->

## Notes

Store rules on apps inside apps are checked in the publishing plan.
