---
schemaVersion: 1
status: draft
priority: normal
owner: null
dependsOn: []
plan: jqcv8idx
reason: null
history:
  - at: 2026-12-23T19:20:29.599Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:31.114Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
---

# Add widgets, sharing and system shortcuts

## Objective

Novogent is reachable from the phone's own places: the share sheet, the home and lock screens, Siri and shortcuts.

## Scope

Cover sharing into a Bot chat on both systems, home and lock screen widgets, live progress of a Bot's work, Siri and Shortcuts actions, and an Apple Watch app. Decide the order and what the first store release contains. Settle how Swift targets join the Expo project.

## Acceptance criteria

- [ ] Sharing a photo or link from another app reaches the chosen Bot.
- [ ] A widget shows what waits without storing message text.
- [ ] A spoken shortcut sends a message to a named Bot.
- [ ] Each item left out of the first release is named.

## Verification

Simulator runs for each extension, then physical devices once signing exists.

## Evidence

<!-- Actual results go here. -->

## Notes

Sharing brings the most daily use and comes first.
