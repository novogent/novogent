# Flow brief

Write the brief in the session, or in a work record when work records were requested. Fill every section; a section that does not apply says why. The same headings are the checklist for reviewing an existing journey, where each gap becomes a finding with its step, state and consequence for the actor.

## Brief template

```markdown
# Flow: <job in the actor's words>

## Actor and job

- Actor population: company owner | team member | Bot (a flow a Bot starts still has a person at its end)
- Surfaces: web | iOS | iPadOS | Android | desktop (planned); a flow lists which of these it covers and the same-day plan for the rest (AGENTS.md "Done means every platform")
- Trigger: the event that starts the job
- Result: the observable state that ends it
- Frequency and stakes: how often, and what a mistake costs

## Entry points

| Entry | Route or source | Capability or permission | When it is unavailable |

## Steps

| # | The actor knows | The actor decides | The system does | Undo or leave |

## State inventory

| Step | State | What the actor sees | Copy key | Next action |

## Recovery

Failures per step, what input is kept, and the next action offered.

## Copy

| Key | Catalog | Text (tr and en) | Units, time or freshness shown |

## Dependencies

| Need | Owner skill | Exists / gap |

## Acceptance

| Smoke step | Widths | States reached | States named as unreached |
```

## State inventory

A step lists each state that can occur for it. "Not applicable" needs a reason, since most steps can load, fail and be denied.

| State                | Requirement                                                                                                            |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Loading              | Keeps the layout of the loaded state; a load over a few seconds says what is loading.                                  |
| Empty                | Gives the reason (nothing yet, filtered out, not permitted, not enabled) and a way forward.                            |
| Denied               | Says the actor lacks access without revealing the record, and names who can grant it when the product defines that.    |
| Error                | States what failed in task terms, keeps the actor's input, and offers retry or an alternative.                         |
| Partial              | Shows what succeeded and what did not, per item for bulk work, with retry limited to the failures.                     |
| Success              | Confirms the result the actor wanted and the next useful action; it does not claim more than the system has confirmed. |
| Disabled             | Explains why an action is unavailable and what makes it available.                                                     |
| Overflow             | Long names, many items and large numbers truncate or paginate without hiding the primary action.                       |
| Stale                | Shows the freshness of derived or provider data when its age changes the decision.                                     |
| Asynchronous outcome | Distinguishes requested, queued, running, completed and externally confirmed; a queued job is not a completed one.     |

## Hardening inputs

A flow that only works with tidy data is not done. The state inventory and the acceptance section cover these inputs, or name the ones the seeded data cannot reach:

- Text: a name or title of 120 characters or more with no spaces, a one-character value, an empty optional field, accented and CJK text, a right-to-left string, and the longest supported translation of every label.
- Numbers: zero, a negative value where the domain allows one, and values in the millions and billions, with the unit and the largest figure a budget or counter can reach.
- Volume: one item, a page boundary, a selection of 1,000 or more for bulk work, and a picker with more than 50 options.
- Failure responses: 400 with field errors, 401, 403, 404, 409 from a concurrent edit, 429, 500, and a timeout or lost connection mid-submit.
- Time: a record seen by two actors at once, and a result that arrives after the actor has left the page.

## Copy rules

- Keys live in `packages/i18n/src/locales` with both a Turkish and an English entry. No literal user-facing string in components (AGENTS.md "No literal UI text").
- Name the thing and the action ("Ask Ada to send the 12 drafts"), not the mechanism ("Submit job").
- An unavailable value reads as unavailable with its reason, never as zero or a bare dash.
- Errors say what happened and what the actor can do next. Codes and internal identifiers go to diagnostics, not the message.
- Confirmation for a destructive action names the records affected and whether the action can be undone.

## Review questions

1. Can the actor finish the job from each entry point without knowing the system's internal structure?
2. Does any step ask the actor for something the system already knows?
3. Does every failure keep the actor's work and offer a next action?
4. Does any success message claim an outcome the system has only queued?
5. Does the flow still work at 390 px wide, with keyboard only, and in the longest supported language?
