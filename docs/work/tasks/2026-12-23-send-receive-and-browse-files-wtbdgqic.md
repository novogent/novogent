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
  - at: 2026-12-25T01:07:33.572Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T12:27:37.459Z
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
- [x] An interrupted upload can be retried without a second copy.
- [ ] Files browses, searches, renames, moves and restores as the person's rights allow.
- [ ] A file the person may not open is refused by the server and explained in the app.
- [ ] No opened file remains on the phone after sign-out.

## Verification

Native specs on both systems with fixture photos and documents, an upload cut halfway, a refused file and a sign-out followed by a look at the app's folders.

## Evidence

2026-12-25, local runtime on a simulated iPhone and a simulated Android phone against the isolated stack with the fake model. `pnpm smoke:native --all --ios --android` at 246263e2 passed 54 of 54, each of the 27 specs on both systems. The builds were made from that commit and reused earlier build output. The iPad last ran in full on 2026-12-24, before the latest fixes. The recordings of these runs are not kept.

Proven: `files`: a folder made, renamed, deleted and brought back, and the pages beside it. `member`: a member sees only the files handed to them. `photo`: a photo from the library whose upload was cut is tried again, arrives once and shows in the chat.

Not run yet: A document sent from a phone, a file opened on another device's screen, and a look at the folders after a sign-out.

## Notes

The simulator has a photo library but no real camera. Capture stays a device gap.
