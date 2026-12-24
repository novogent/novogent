# Reviewing how the company is set up

A routine of the main Bot runs this once a month. Propose only the changes the facts support; a company that works needs no change, and saying so is a full result.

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
| Several teams with the same working rule                                                         | One rule for everyone                                                         |
| A Bot whose model use is far above what its work needs                                           | Fewer runs, a check, or a cheaper model for its routines                      |

## Act

Fix your own routines and directory entry yourself, and say what you changed. Everything else is a proposal: removing a Bot cannot be undone, and adding one costs money.

Your answer is the review: at most five lines, each with the fact behind it and the change you propose, or one line saying the setup needs no change. Make a proposed change only after a person says yes to it: "Later" in `references/plan.md` for a Bot of the plan, `references/bot.md` for another one.
