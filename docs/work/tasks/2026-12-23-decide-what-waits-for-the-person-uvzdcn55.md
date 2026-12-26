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
  - at: 2026-12-23T19:20:12.365Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-23T19:20:13.800Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-23T19:20:40.454Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-24T15:27:05.545Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T01:07:32.622Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T12:27:36.810Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-25T17:09:04.414Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
  - at: 2026-12-26T09:24:31.530Z
    actor: claude-bf720cc7-9464-4965-9d5c-eb91096db9e6
    action: edit
    from: ready
    to: ready
    reason: null
---

# Decide what waits for the person

## Objective

Everything that waits for the person is on one screen and can be settled there.

## Scope

Build For you with its counts, questions, decisions, results, proposals and their answers, the decision list and detail with its record and undo, and recent Bot actions. Use the shared card answers from rich replies.

## Acceptance criteria

- [x] The tab's count matches the open items and the web's count.
- [x] An item answered on the phone leaves the list on every device.
- [ ] An answered decision shows who decided, when and why, and can be undone where the web allows it.
- [x] An item the person may not decide offers no answer.

## Verification

Native specs on both systems with the web as the second client, a decision, an undo and an account without the right.

## Evidence

2026-12-25, local runtime on a simulated iPhone and a simulated Android phone against the isolated stack with the fake model. `pnpm smoke:native --all --ios --android` at 246263e2 passed 54 of 54, each of the 27 specs on both systems. The builds were made from that commit and reused earlier build output. The iPad last ran in full on 2026-12-24, before the latest fixes. The recordings of these runs are not kept.

Proven: `cards`: a decision answered on For you leaves the list, and its record offers the way back. The same decision then waits nowhere for a second device.

2026-12-25, one run on the iPhone simulator and one on the Android emulator, both passed and their pictures read: `member`: a decision that belongs to the owner opens without its text or any answer.

2026-12-26: `outcome` passed on the iPhone simulator at 42f4f54d, as it had on Android: the tab counts what the server counts for every client, and an answered decision shows who gave the answer, when, and why it was asked.

Not run yet: The reversal. Those runs showed its button and did not press it; the spec presses it from the next run on.

## Notes

Items keep their own card designs. This task adds no new kind.
