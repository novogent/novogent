# Evidence sources

A class needs occurrences you can cite. Read these in order and stop once the class has two, or one occurrence of a rule that already existed.

| Source                | How to read it                                                                                               | What it shows                                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| The correction itself | The correction's words and the diff or command it corrected.                                                 | The first occurrence and the wrong action.                                                                                            |
| Guard refusals        | `pnpm hooks:report --since 30d`                                                                              | Actions agents keep attempting; a refused rule with many sessions is a class the guard already holds, so look for the path around it. |
| Shared memory         | `pnpm ctx recall <path>` for the touched paths; `docs/memory/` entries of type `feedback` and `trap`.        | A mistake already recorded once: its second occurrence makes it a class.                                                              |
| Commit history        | `git log --oneline -S '<pattern>'`, `git log --grep 'fix('`, `git log --grep '^Revert'` on the owning paths. | Earlier fixes of the same shape, and the commit whose pre-fix state becomes the test fixture.                                         |
| Existing rules        | `grep -n` the class's terms in `AGENTS.md` and the owning skill.                                             | Whether a rule already existed; if so, this is a repeat and needs an enforcer.                                                        |
| Instruction evals     | `tooling/scripts/evals/agents-md.json` and the skill's `evals/cases.json`.                                   | Whether the judgment call is already measured.                                                                                        |
| Workaround comments   | `grep -rn` for comments that explain a cast, a copy or a local wrapper near the touched code.                | An owner that agents route around instead of fixing.                                                                                  |

Cite each occurrence by commit hash, session date with the corrected command, or memory entry id. An occurrence you cannot cite does not count toward the class.
