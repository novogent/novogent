---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - 6gcjza15
  - y5q9taud
  - uvzdcn55
  - ksgbubo4
  - hnj0vpa7
  - tcjq1qql
  - qe8qmfyr
  - wu2qkezk
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:20:24.542Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:26.012Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:42.643Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-23T19:26:57.916Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: ready
    to: draft
    reason: The app has to take most updates without a new native build, which adds a task and widens the decisions.
  - at: 2026-12-23T19:27:05.062Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:27:07.727Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-24T15:27:08.248Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T01:09:31.204Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T01:09:46.349Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T12:27:38.972Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T13:38:05.079Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: ready
    to: draft
    reason: The iPad, tablets, physical phones and VoiceOver leave the scope, and only specs a change reaches run again.
  - at: 2026-12-25T13:38:06.051Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-25T13:38:21.218Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: ready
    to: draft
    reason: The iPad, tablets, physical phones and VoiceOver leave the scope, and only specs a change reaches run again.
  - at: 2026-12-25T13:38:21.464Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-25T13:38:22.492Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-25T16:06:30.517Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T16:08:56.988Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T16:13:41.635Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T16:14:54.554Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T16:26:19.698Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-26T09:24:32.019Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
---

# Prove the phone app against the whole product

## Objective

Show that the finished app covers the product on all its devices, languages and failure cases, and close what it does not.

## Scope

Repeat the coverage review of every web route and mounted procedure against the current checkout, including features added while the plan was open. Run the journey on a simulated iPhone and an emulated Android phone. The iPad, tablets and physical phones are out of scope and stay named as not run. Cover light and dark, Turkish and English, one right-to-left language, the largest text size, reduced motion and TalkBack.

Measure start time, memory, scrolling and app size in release builds and record limits. Update the feature status in the README. List what only a physical phone can prove. Fix defects at their owner.

## Acceptance criteria

- [x] Every web route and mounted procedure has a native counterpart or a stated reason for its absence.
- [ ] Every native spec has passed on both systems since the code it exercises last changed.
- [ ] A person using only TalkBack can sign in, chat, answer a card and change a setting.
- [ ] The largest text size leaves every primary action reachable.
- [ ] Start time, memory, scrolling and size are recorded with a limit for each.
- [x] The README and the mobile reference describe the delivered app and its device gaps.

## Verification

The full native suite, a manual pass with each screen reader, release build measurements, the affected web smoke specs and one `pnpm run ci`.

## Evidence

2026-12-25, local runtime on a simulated iPhone and a simulated Android phone against the isolated stack with the fake model. `pnpm smoke:native --all --ios --android` at 246263e2 passed 54 of 54, each of the 27 specs on both systems. The builds were made from that commit and reused earlier build output. The iPad last ran in full on 2026-12-24, before the latest fixes. The recordings of these runs are not kept.

Proven: All 83 web route files stand in the plan's table and have a screen on the phone; the login, device and invitation pages of the browser are its start and connect screens. Of the procedures the web calls, the phone lacks two that only the desktop app uses (`files.locate`, `devices.alone`) and one of the browser's invitation page (`invitations.check`). No control in 143 recorded Android screens lacks a name, and every one drawn under 44 points, apart from a name inside a sentence, has a wider touch area. The README and the mobile reference were read against the app. Measured on the Android emulator: first screen 1.05 s (limit 2 s), memory 290 to 390 MB while a long chat scrolls (limit 450 MB), installed file 107 MB (limit 120 MB), code download 17 MB (limit 20 MB). Half of the frames of a long scroll took 32 ms or more on a busy computer, which says nothing about a phone.

Not run yet: The suite after a build with no earlier output, the iPad since the latest fixes, both screen readers, the largest text on every primary action, scrolling on a real phone, and one `pnpm run ci` on the pushed commit.

Specs changed or added since then, on simulated phones, each passed on the system named:

- iPhone and Android: `duty`, `follows`, `member`, `menu`, `published`, `shelf`.
- Android only: `groups`, `topics`, `outcome`, `offers`, `reading`, `moving`. On the iPhone `outcome`, `offers`, `reading` and `moving` failed on faults of the specs, which 6eaf85a2 corrects.

2026-12-26, each passed on the system named:

- iPhone, a build of 42f4f54d: `calendar`, `groups`, `offers`, `outcome`, `reading`, `signin`, `topics`, and `moving` after a repair of its stand-in (dbc8e2bd).
- Android, a build of the tree after be56f3b7: `calendar`, `network`, `signin`.

Open: `signin` on the iPhone with 09cce0cf, which changes where a sign-in is sent, and the workspace's files after a close from another device.

By hand on the iPhone simulator, 2026-12-25, a build of d910de96 with no server running: an update keeps the sign-in; the next save moves the chat list from the documents to the cache folder; signing out removes the list, the pages last opened and iOS's store of answers, which had held a chat's history; the app deleted and installed again opens its first screen. That the server's `no-store` keeps new answers off the disk was seen with Apple's network cache on the Mac, not in the app.

## Notes

Simulator results do not prove camera, microphone, Bluetooth, battery use or delivery to a locked phone.
