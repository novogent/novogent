---
name: ng-correct
description: "Use when the maintainer corrects an agent for a mistake, especially one already corrected before or already covered by a rule, or asks to make a recurring mistake class impossible. Find the class and its past occurrences, then fix it at the highest enforcement level that works: owner design, types, a validator or hook guard whose refusal names the fix, a test, and only then a skill or AGENTS.md rule. Diagnosing an unknown failure uses ng-verification; reviewing a diff uses ng-review."
---

# Correct a recurring mistake

## Scope

Inputs are the correction, the mistake it names and the session or commit where it happened. Output is the immediate fix, plus, for a repeated class, a change that makes the next occurrence fail at the moment it is written, a check proven to fail on a real past occurrence, and a report of each class with its evidence, the level chosen and why every higher level did not work. The reader to design for is an agent that sees only the files it opened, copies the nearest example and takes the shortest path that compiles.

## Procedure

1. Fix the corrected instance first, at its owner, under the root rules. The rest of this procedure never delays that fix.
2. Name the class: the wrong action stated so a check could recognize it ("an `await` inside a per-record loop in a router", "`git stash` in any form", "an import of `@novogent/hermes` from a client"), not the incident. Collect occurrences from the sources in [the evidence sources](references/evidence-sources.md). A class counts once it has two occurrences, or one occurrence of a rule that already existed: a rule that did not prevent its mistake is a repeat.
3. Search for an existing enforcer before writing one: `ls tooling/validate/src/checks`, the guards in `tooling/scripts/src/hooks/`, `pnpm ctx find <words>` and the owning skill. A check that almost catches the class is widened; a second check for the same class is not added.
4. Choose the level by walking [the enforcement ladder](references/enforcement-ladder.md) from the top and stopping at the first level that fully covers the class. Write down why each higher level does not.
5. Implement it. A validator or guard refusal names the file, symbol or command to use instead. When the pattern already occurs, record the existing occurrences in the check's shrink-only baseline so it refuses only new ones; never add an inline exception mechanism beside the baseline.
6. Prove it with a test whose fixture reproduces a real past occurrence, cited by commit, session or memory entry, and confirm the test fails without the check and passes with it. Run the same command the pre-commit hook or `pnpm run ci` runs.
7. Point the rule at its enforcer. When the class is also an `AGENTS.md` or skill rule, name the enforcer in that rule (``the `core-platform-free` validator refuses …``) so a reader sees what fails; `pnpm agents:check` verifies every named validator exists. When enforcement makes a written rule unnecessary, shorten or delete the rule in the same change.
8. Promote the evidence. A `docs/memory/` entry whose mistake the new enforcer now refuses is deleted with `pnpm ctx promote <id> --to <enforcer path>`, because its owner carries the fact (the promotion order in [the memory contract](../../../docs/memory/README.md) is this ladder).
9. Commit each class on its own, apart from the corrected instance, under AGENTS.md "Commit as work completes".

## References

- [Evidence sources](references/evidence-sources.md): read at step 2 to find past occurrences.
- [Enforcement ladder](references/enforcement-ladder.md): read at step 4; it names where each level lives and its cost.
- [ng-verification](../ng-verification/SKILL.md) when the check itself misbehaves or its coverage is the question; [ng-architecture](../ng-architecture/SKILL.md) when the owner fix needs an unsettled ownership decision.

## Failure handling

- If no level above a written rule can cover the class, because the mistake is a judgment call, write the rule in the owning skill and add an `agents:eval` or skill eval case that a model would fail without it. State in the report that nothing fails when an agent skips it.
- If the new check refuses existing code, baseline the existing occurrences; do not weaken the check until it passes, and do not fix every occurrence in the same commit unless the fix is mechanical.
- If the enforcer would need a reserved action, another contributor's uncommitted hunks or a product decision, deliver the levels you can, then create a task with `pnpm task:create` naming the class, its occurrences and the missing enforcer.
- If only one occurrence exists and no rule covered it, fix the instance and record a `feedback` or `trap` entry with `pnpm ctx remember`; the second occurrence escalates it.

## Completion

The corrected instance is fixed, each repeated class has an enforcer at the highest level that covers it, its test fails on a real past occurrence and passes on the fix, the rule text names that enforcer or is removed, and the report states each class, its evidence, the level and why higher levels did not work. A new rule with no enforcer and no stated reason, or a check never seen failing, leaves the correction incomplete.

## Decisions

None owned.
