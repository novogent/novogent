# Break checks

The report shape and the mistakes to look for before handing a break run over.

## Report what broke

Report findings as a table, broken scenarios first:

| Scenario                            | Observed                                      | Owner           |
| ----------------------------------- | --------------------------------------------- | --------------- |
| One unbreakable 60-character string | Overflows the card, no wrap and no truncation | `ng-typography` |
| Zero items                          | Blank region with no message                  | `ng-ux`         |

"Everything survived" is a complete and useful report. Say which scenarios are on the page and where it is running, so the user can see every one themselves, and end there rather than padding the result with preferences.

## Before you finish

| Mistake                                                    | Fix                                                                                                          |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Every axis run against every component                     | Keep only the axes whose cue matches, and say which you dropped                                              |
| A predicted failure reported as observed                   | Render it, or leave it out                                                                                   |
| A scenario missing the content it was fed                  | The harness is broken, not the component; build the fixtures in a module the route imports, then reload once |
| A rebuilt lookalike component in the harness               | Import the real component from the project                                                                   |
| The harness restyles or re-themes the component            | The app's layout, fonts and tokens as they are; labels and widths are all the page adds                      |
| A browser launched, debugged or screenshotted per scenario | One load and one look, or hand the URL over and skip the look                                                |
| Findings phrased as taste                                  | Report what was visible on the page, or nothing                                                              |
| A break reported without an owner                          | Name the domain skill whose rules diagnose it                                                                |
| A clean run padded with suggestions                        | "Everything survived" plus the scenario list is the report                                                   |
| The viewport resized scenario by scenario                  | Widths are fixed containers on the page; one load shows them all                                             |
| A break in the table but unmarked on the page              | Note it under the scenario's label; the page reads as the report on its own                                  |
| Page deleted in the same turn as the report                | The page is half the report; delete only on the user's word                                                  |
