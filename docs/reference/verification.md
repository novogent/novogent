# Verification

What each check proves, and where it runs. The root contract owns which evidence a change needs (AGENTS.md "Gates before the closing commit"); [verification](../../.agents/skills/novogent/references/verification.md) owns diagnosis and proof design.

## Checks

| Check                                                                                               | Proves                                                                                                                                      | Does not prove                                        |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `pnpm lint`, `pnpm format`                                                                          | oxlint correctness rules and oxfmt formatting.                                                                                              | Behavior.                                             |
| `pnpm validate`                                                                                     | Novogent's architecture rules (`tooling/validate/src/checks`) against their shrink-only baselines.                                          | Runtime reachability.                                 |
| `pnpm --filter <pkg> check-types`                                                                   | The package typechecks, including its project references.                                                                                   | That a caller exists on every client.                 |
| `pnpm --filter <pkg> test`                                                                          | The package's unit tests (`node --test`, `tsx --test` or vitest).                                                                           | The Hermes protocol or a rendered page.               |
| `pnpm hermes:contract`                                                                              | Gateway methods Novogent uses and the plugin's `/health` and `/capabilities` work on the installed Hermes, development home and fake model. | A real model's output or a real company's home.       |
| `pnpm hermes:plugin`                                                                                | Hermes's plugin doctor accepts `hermes-plugin/` and its Python route tests pass, with the development home.                                 | That the API host serves the routes.                  |
| `pnpm smoke`                                                                                        | Pages reached through real routes on an isolated stack, scanned for accessibility in light and dark; `--evidence` also writes screenshots.  | Native or desktop screens.                            |
| `pnpm smoke:native`                                                                                 | A release build of the phone app reaches its screens on simulators, against an isolated stack.                                              | A real phone: its camera, microphone, push and speed. |
| `pnpm perf:check`, `pnpm perf`                                                                      | Route byte budgets of a build; LCP, CLS and TBT on the smoke stack.                                                                         | Performance on a phone or a remote connection.        |
| `pnpm agents:check`, `pnpm skills:check`, `pnpm work:check`, `pnpm ctx:check`                       | The structure of the contract, the Novogent skill, decisions, work records, memory and exemplars.                                           | That their content is true.                           |
| `pnpm deps:check`, `pnpm deps:audit`, `pnpm deadcode:check`, `pnpm dupes:check`, `pnpm emoji:check` | Catalog use, advisories, dead code, clones and emoji against their baselines.                                                               | That a reported candidate is really unused.           |

## Where checks run

- **After each file edit (Claude Code):** the validator on that file ([validate-scoped hook](../../tooling/scripts/src/hooks/validate-scoped.mjs)).
- **Pre-commit:** staged-scoped checks only ([.husky/pre-commit](../../.husky/pre-commit)); commitlint on the message ([.husky/commit-msg](../../.husky/commit-msg)).
- **Before a push:** `pnpm run ci` ([tooling/scripts/src/ci.mjs](../../tooling/scripts/src/ci.mjs)), the only full gate, since there is no hosted CI. A green run on a clean tree records a marker for its commit, and the git guard refuses to push a commit without one (AGENTS.md "Push a green main only").
- **Native and desktop:** simulator, device or desktop-shell evidence; iOS work runs on a Mac. `pnpm smoke:native` runs the phone app's specs on an iPhone, an iPad and an Android phone simulated on this Mac. A platform without evidence is a named gap (AGENTS.md "Done means every platform").
