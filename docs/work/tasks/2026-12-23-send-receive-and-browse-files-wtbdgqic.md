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
  - at: 2026-12-23T19:20:05.415Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:07.095Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:39.199Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-24T15:27:03.727Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
---

# Send, receive and browse files

## Objective

A person sends photos and documents to a Bot, opens what it made and finds it again.

## Scope

Cover the photo library, camera, document picker, paste, upload progress, cancel and retry in the chat. Open images, PDF, text, tables, audio and video in the app, and hand any file to the system's share sheet. Build the Files section with folders, search, handed-over files, versions and the actions the person's rights allow.

A file shown on the phone lives in temporary storage and is removed when the app locks, signs out or restarts. Large uploads continue where the system allows and report an interruption plainly.

## Acceptance criteria

- [ ] A photo and a document reach the Bot and open from the chat on another device.
- [ ] An interrupted upload can be retried without a second copy.
- [ ] Files browses, searches, renames, moves and restores as the person's rights allow.
- [ ] A file the person may not open is refused by the server and explained in the app.
- [ ] No opened file remains on the phone after sign-out.

## Verification

Native specs on both systems with fixture photos and documents, an upload cut halfway, a refused file and a sign-out followed by a look at the app's folders.

## Evidence

2026-12-24, local runtime on a simulated iPhone, iPad and Android phone against the isolated stack with the fake model. The full `pnpm smoke:native` run from a clean build passed 59 of 63; the four failures were faults of two specs, which passed on all their devices after the correction. The recordings of these runs are not kept.

Proven: `files`: a folder made, renamed, deleted and brought back, and the pages beside it. `member`: a member sees only the files handed to them.

Not run yet: A photo and a document sent from a phone, an upload cut halfway, and a look at the folders after a sign-out.

## Notes

The simulator has a photo library but no real camera. Capture stays a device gap.
