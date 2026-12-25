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
  - at: 2026-12-24T15:27:06.829Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T17:09:03.560Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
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
- [x] An app the person may not open is refused by the server.
- [ ] A page cannot leave its frame, read the session or reach another app's records.
- [x] A newly published version replaces the open page without losing what the person typed unsaved, or warns first.

## Verification

Native specs on both systems with the template app and a hostile app that tries each forbidden path. Run the bridge tests for every client.

## Evidence

2026-12-24, local runtime on a simulated iPhone, iPad and Android phone against the isolated stack with the fake model. The full `pnpm smoke:native` run from a clean build passed 59 of 63; the four failures were faults of two specs, which passed on all their devices after the correction. The recordings of these runs are not kept.

Proven: `apps`: a ready-made view opened, added and removed, its page drawn with its sample data, and an unknown address answered.

2026-12-25, one run on the iPhone simulator and one on the Android emulator, both passed and their pictures read: `member`: an app closed to the person is not there for them. `published`: a new version waits beside words that are not saved and says what happens to them, and with nothing typed it opens at once. The same page keeps a record that another device reads, reaches no cookie, storage, token, parent page or closed action, and gets nothing when the person closes Novogent's camera screen.

Not run yet: The app of the guide's template itself, a file the person does agree to, and a try at another app's records.

## Notes

Store rules on apps inside apps are checked in the publishing plan.
