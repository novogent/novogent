---
schemaVersion: 1
status: done
priority: high
owner: null
dependsOn:
  - z4nu4lkl
  - oyac0jsj
plan: whp0uduc
reason: null
history:
  - at: 2026-12-21T22:10:44.390Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: create
    from: null
    to: draft
    reason: null
  - at: 2026-12-21T22:17:43.964Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: edit
    from: draft
    to: draft
    reason: null
  - at: 2026-12-21T22:18:11.550Z
    actor: codex-01a299ee-d2f6-7bc2-8382-8b2b1aaebe62
    action: transition
    from: draft
    to: ready
    reason: null
  - at: 2026-12-22T02:26:36.505Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: ready
    to: in_progress
    reason: null
  - at: 2026-12-22T03:18:22.399Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: edit
    from: in_progress
    to: in_progress
    reason: null
  - at: 2026-12-22T03:18:23.240Z
    actor: claude-db49507c-cedd-402c-8828-2b1d105e029b
    action: transition
    from: in_progress
    to: done
    reason: null
---

# Enforce assignments and protect work results

## Objective

Allow people to assign work to permitted Bots and receive the result without extending their rights through the board, automation or another Bot.

## Scope

Connect the task picker, [board router](../../../packages/api/src/routers/board.ts), Bot actions, routines, handover and delivery to the assignment decision. Resolve the current assignee and originating audience on creation, reassignment, execution and return. Cover work surfaced in goals, reports, cards, activity and links to a source conversation.

Keep deliberately company-visible work usable. Protect private inputs, references and results when work moves between people or Bots. Reuse directed messaging for a handoff and existing budget controls for execution. Keep the reporting hierarchy unchanged.

## Acceptance criteria

- [x] A person with assignment permission can submit work through the actual picker and receive the result from the intended Bot.
- [x] A person with messaging alone cannot assign or reassign work through a direct call, a template or a Bot acting on their behalf.
- [x] A private source, attachment or result stays outside a broader board, report or handover unless it was explicitly shared with that audience.
- [x] A scheduled or queued job whose permission was removed makes no new dispatch to the former target.
- [x] A late result from an earlier assignment cannot reach a new assignee or an unintended conversation.

## Verification

Run the task flow from the web picker through actual board storage, a fake-model turn and the returned result. Pair it with API tests for a forbidden target, a stale queued execution and reassignment during delivery. Inspect dispatch counts, result visibility and the change log from each account.

## Evidence

**Behavior.** A card is read by whoever may give its Bot work. One taken off its Bot stays with those people, and one whose Bot is gone goes to the owners. Whoever rewrites, answers, moves on or hands on a card becomes the person it runs for, and Hermes then forgets the chats that followed it. When a person loses the right to give a Bot work, the server parks their open cards for it with the reason and pauses their routines (`company/standing-work.ts`); giving the right back starts neither. What a Bot asks or raises in a person's own conversation is listed, notified and answered for that person alone (`for_user` on `decision` and `bot_card`). Hermes's own board tools ask the server before they read or change a card that is not the run's own.

**Browser, development Hermes 1.0.8 and the fake model.** `work-results.spec.ts` uses three accounts on one Bot. The member with `assign` gives a task from the round button, the Bot's worker runs it and the result is on the task's page. The member with `message` alone cannot open, create or reassign a task by a direct call, and the Bot's own call for them is refused with FORBIDDEN. A card the Bot raises in that member's chat shows on their page and for neither the other member nor the owner. `decisions` (7), `hub` (3), `routines` (10), `board` (7), `cards` and `takeover` pass too. `bot-actions.spec.ts` takes `assign` from a member whose routine ran: Hermes shows it paused, and it stays paused after the right was given back.

**Tests.** API suite 755 of 755, with: a queued card parked after its person lost the right, still parked after a budget release and after the right came back, and started again by somebody else; the chats that followed a card dropped before it changes hands; a late answer that is not written on a card another Bot was given; a card taken off its Bot and one whose Bot is gone, by reader; decisions and raised cards by reader. Plugin tests 201 of 201, with the gate for every board tool and the route that ends a card's followers against Hermes's own board database. Types of all packages, `pnpm lint`, `pnpm validate`, `pnpm db:check`, `pnpm skills:check`, `pnpm dupes:check` and `pnpm deadcode:check` are clean.

**Limits.** A report a Bot publishes is for the whole company by design. A file given with a task lies in the shared working folder, which only an owner browses; reading files by a copied path is task `ee39xrcp`. Templates that place Bots or work are an owner's action. No run waited for a paused routine's next time to come. iOS and Android are not built.

## Notes

Leave work that loses an eligible assignee in a visible recoverable state for an authorized person. Do not silently give it to the main Bot or the reporting manager. Retry only after resolving the current authority and prior outcome.
