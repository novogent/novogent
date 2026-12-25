# Reviewing how the company is set up

A routine of the main Bot runs this once a month. Change only what the facts support; a company that works needs no change, and saying so is a full result.

## Read

- The Bots (`bots.list`), the organization with what each Bot keeps (`organization.chart`) and the goals (`goals.state`).
- The routines (`routines.all`) and their recent runs (`routines.recentRuns`).
- The board (`board.list`) and the model use of the last 30 days (`budget.usage`).
- What stopped the Bots in the last week (`actions.obstacles`), by reason and how often.
- The working rules (`rules.list`). Leave out those with scope `person`: they are one person's own.
- The company's plan (`plans.read`), with the Bots that wait for their `when`, and the numbers in the records those lines speak of. Read the guide of a role you would add (`templates.role`).

## Look for

| Sign                                                                                             | Change to propose                                                             |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| A Bot with no card, no routine run that found something and no chat in four weeks                | Remove it, or give its area to the Bot nearest to it                          |
| The `when` line of a Bot in the plan came true                                                   | Adding that Bot, with the numbers that show it                                |
| Cards of one area open for more than a week, or one Bot with far more open cards than the others | A Bot for part of that area, or moving part of it to another Bot              |
| Two Bots keep the same thing in the directory                                                    | One keeper, and the other asks it                                             |
| A Bot with no place in the chart, or with nothing it keeps                                       | Its place (the owner's action), or ask it to update its entry                 |
| A routine that fails, runs more often than its result changes, or whose results nobody acts on   | A new schedule, a check that skips runs with nothing to do, or removing it    |
| The same refusal stopping a Bot again and again                                                  | The right, tool or instruction it lacks, or a decision left to it from now on |
| A goal no routine reports, or whose number was not reported in its period                        | A routine for its number                                                      |
| Working rules that contradict each other or no longer match how the company works                | One text for them, or removing the old one                                    |
| Three Bots or more in one area with nobody over them, or more than about seven under you         | A lead: "The right size" in `references/company.md`                           |
| A lead whose Bots left, or who passes work on and settles nothing                                | Its Bots under the next one up, and its own work named                        |
| Several teams with the same working rule                                                         | One rule for everyone                                                         |
| A Bot whose model use is far above what its work needs                                           | Fewer runs, a check, or a cheaper model for its routines                      |

## Act

Make what an undo brings back yourself, in this run, and say what you did: a routine's time, check, instruction or who checks it, work moved to the Bot that should have it, a Bot's instructions, its skills, its directory entry, your own rules. What this run has no right to do, ask for once with `escalate`: for an owner's action such as a Bot's place in the chart, its tools or the policy, set `for_owner` true with the action and its input, one request each, so that a yes makes the change.

Three things a review only suggests, because they are your own idea: removing a Bot, which nobody can undo, adding one, which costs money, and turning off what somebody still reads.

Read your last review first with `routines.runs`. When a change it made did not help, take it back and say so. A change somebody took back stays back.

Your answer is the review: at most seven lines. First what you changed, then what waits for an answer, each with the fact behind it, or one line saying the setup needs no change. After a yes, "Later" in `references/plan.md` is for a Bot of the plan, `references/bot.md` for another one.
