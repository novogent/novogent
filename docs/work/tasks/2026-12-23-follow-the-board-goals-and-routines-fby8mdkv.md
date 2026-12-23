---
schemaVersion: 1
status: ready
priority: high
owner: null
dependsOn:
  - lw378v0a
plan: v18o39h1
reason: null
history:
  - at: 2026-12-23T19:20:13.898Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:15.746Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:40.759Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
---

# Follow the board, goals and routines

## Objective

A person gives work to Bots, follows it and sets what runs on a schedule, from the phone.

## Scope

Build the board with its columns, cards, comments, blockers and giving a task, goals and their progress, and routines with their schedule, runs, results, webhook and time zone. On a phone show one column at a time. Moving a card has a menu beside any drag.

## Acceptance criteria

- [ ] A task given on the phone reaches the Bot and shows its result.
- [ ] A card moves with the menu and with a drag, and both can be undone.
- [ ] A routine made on the phone runs at the time shown, in its own zone.
- [ ] A goal shows the tasks that serve it and their state.
- [ ] A refused change leaves the card where it was and says why.

## Verification

Native specs on both systems for a task from start to result, a move and undo, a routine run now, and an account without the right. Check a routine set in another time zone.

## Evidence

<!-- Actual results go here. -->

## Notes

Dates follow the reader's clock rule in AGENTS.md.
