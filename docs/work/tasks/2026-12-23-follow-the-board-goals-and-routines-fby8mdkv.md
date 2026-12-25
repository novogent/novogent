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
  - at: 2026-12-24T15:27:05.800Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T17:09:04.120Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
---

# Follow the board, goals and routines

## Objective

A person gives work to Bots, follows it and sets what runs on a schedule, from the phone.

## Scope

Build the board with its columns, cards, comments, blockers and giving a task, goals and their progress, and routines with their schedule, runs, results, webhook and time zone. On a phone show one column at a time. Moving a card has a menu beside any drag.

## Acceptance criteria

- [x] A task given on the phone reaches the Bot and shows its result.
- [ ] A card moves with the menu and with a drag, and both can be undone.
- [ ] A routine made on the phone runs at the time shown, in its own zone.
- [x] A goal shows the tasks that serve it and their state.
- [ ] A refused change leaves the card where it was and says why.

## Verification

Native specs on both systems for a task from start to result, a move and undo, a routine run now, and an account without the right. Check a routine set in another time zone.

## Evidence

2026-12-24, local runtime on a simulated iPhone, iPad and Android phone against the isolated stack with the fake model. The full `pnpm smoke:native` run from a clean build passed 59 of 63; the four failures were faults of two specs, which passed on all their devices after the correction. The recordings of these runs are not kept.

Proven: `board`: a task given to a Bot with its result, a card moved by its menu and put back, a form without words refused where it is written, a routine made and paused, and the goals.

2026-12-25, one run on the iPhone simulator and one on the Android emulator, both passed and their pictures read: `duty`: a goal lists the task that serves it with its Bot and its state, a routine runs by itself at its time, and a move of a card that is gone is refused with the reason.

Not run yet: A move by drag, a routine made on the phone that runs in another zone, and a refused move of a card that is still on the board.

## Notes

Dates follow the reader's clock rule in AGENTS.md.
