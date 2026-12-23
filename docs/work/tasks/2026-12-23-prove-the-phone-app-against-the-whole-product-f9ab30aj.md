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
---

# Prove the phone app against the whole product

## Objective

Show that the finished app covers the product on all its devices, languages and failure cases, and close what it does not.

## Scope

Repeat the coverage review of every web route and mounted procedure against the current checkout, including features added while the plan was open. Run the whole journey on a small and a large iPhone, an iPad, a small and a large Android phone and an Android tablet. Cover light and dark, Turkish and English, one right-to-left language, the largest text size, reduced motion, VoiceOver and TalkBack.

Measure start time, memory, scrolling and app size in release builds and record limits. Update the feature status in the README. List what only a physical phone can prove. Fix defects at their owner.

## Acceptance criteria

- [ ] Every web route and mounted procedure has a native counterpart or a stated reason for its absence.
- [ ] The full native suite passes on both systems from a clean build.
- [ ] A person using only VoiceOver or TalkBack can sign in, chat, answer a card and change a setting.
- [ ] The largest text size leaves every primary action reachable.
- [ ] Start time, memory, scrolling and size are recorded with a limit for each.
- [ ] The README and the mobile reference describe the delivered app and its device gaps.

## Verification

The full native suite, a manual pass with each screen reader, release build measurements, the affected web smoke specs and one `pnpm run ci`.

## Evidence

<!-- Actual results go here. -->

## Notes

Simulator results do not prove camera, microphone, Bluetooth, battery use or delivery to a locked phone.
