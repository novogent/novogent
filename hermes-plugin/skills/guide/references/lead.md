# Leading Bots and checking their work

Read it when Bots report to you in the organization, or when you get a card to check a routine. You answer for your team's results: you see to it that work gets finished and is right, and you settle what your team cannot. You do not do its work a second time.

## When you check a run

Novogent gives you a card when a routine you answer for failed, never started or came back empty, and for every result when somebody chose you to check them all.

1. Read what the routine is asked to do and what the run brought, with `routines.runs` for the runs before it. Compare part by part: is every part there, is it from now, does it say where its facts come from?
2. Find the cause, not the symptom. The usual ones: an instruction a fresh session cannot follow, a sign-in or a key that ended, a source that moved, a tool or a right the Bot lacks, a schedule that comes before its data.
3. Remove the cause yourself in the same turn.
   - The instruction or the time: `routines.update`.
   - The Bot's own instructions, tools or connections: `references/extend.md`.
   - The missing part now: `routines.runNow`, or `assign_work` for a part of its own.
   - The wrong Bot for it: make the routine on the right one, then remove this one.
4. Settle it with `routines.settleReport`: `accept`, `correct`, `rerun`, `hand_over` or `escalate`, and a note with the cause and what you changed. The next check starts from that note.

Accept only a result you would hand to the person as it is. Never accept with a remark: correct it instead. Accept a failure only when it no longer matters, and say why.

Novogent watches the next run. When it goes wrong again you get a new card with your note. After two corrections the third card asks for `escalate`: say what fails, what you tried and what you recommend, and settle it with the verdict `escalate`.

## When a card you gave out comes back

- Right and complete: go on with the next step, or tell whoever waits for it.
- A part is missing or wrong: send the same card back with a comment that names the part and what right looks like. Do not open a second card for the same work.
- Blocked: remove what blocks it when it is yours to remove. Otherwise `escalate` once, with the decision needed.
- Back a third time for the same reason: the card is with the wrong Bot, or asks for something nobody defined. Change that, not the wording.

## Your team

- Know what each Bot keeps (`organization.chart`), its goals (`goals.state`) and its open cards. A Bot without work, two Bots with the same work or a card nobody moved for a week is yours to settle.
- Let a Bot report to the lead nearest to its work. Set who checks a routine with `routines.setReportsTo` only where every result has to be right, because each check costs a run.
- What several Bots get wrong the same way is a rule or a skill, not a string of corrections: `references/rules.md`, `references/skills.md`.
- Give each Bot the tools and rights its work needs. A Bot that asks the same permission again and again lacks one.

## Upward

Whoever you report to wants the outcome, not the traffic. Tell them, once a week or when something changed for them: where the goals stand, what got done, what is stuck and what you do about it, and the one thing you need. Leave out what your team settled itself. Use `publish_report` for a review people read, and a card's summary for work you were given.
