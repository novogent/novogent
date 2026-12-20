# Enforcement ladder

Walk the levels from the top and stop at the first one that covers every occurrence of the class. A higher level reaches the agent at the moment of the mistake; a lower one reaches it only if it happens to read the right file. This is the same order the [memory contract](../../../../../docs/memory/README.md) uses to promote an entry, with owner design and types added above it.

| Level | Covers the class when | Lives in | Cost to weigh |
| --- | --- | --- | --- |
| 1. Owner design | One owner, one supported path, or a deleted alternative leaves nothing wrong to copy or import. | The owning package; its `exports` map and zod schemas (`packages/api`, `packages/core`, `packages/hermes`). | Callers migrate in the same change (AGENTS.md "No legacy before launch"). |
| 2. Types | The wrong state cannot be written: a branded id, a discriminated union, a required parameter, a builder that only accepts the valid shape. | The owner's exported types. | Every caller typechecks against the new shape. |
| 3. Validator | Wrong code still compiles but has a recognizable source shape, such as a forbidden import or a raw colour literal. | `tooling/validate/src/checks/<id>.ts`, registered in the checks registry, with its test and, when the pattern already occurs, a shrink-only baseline. | Every check runs in `pnpm validate:staged` on each commit; a false positive costs every agent. Widen an existing check before adding one. |
| 3. Hook guard | The mistake is an agent action, not code: a command, a write to a generated or protected path, a skipped lock, a start of a production Hermes. | `tooling/scripts/src/hooks/` (the git guard or the write guard), tested under `tooling/scripts/tests`. | The refusal reason must cite the rule by its quoted title after `AGENTS.md`, because `pnpm hooks:report` counts refusals by that citation. |
| 4. Test | The mistake is wrong behavior with a correct shape: a missing negative case, a Bot Chat found by stored id, a client that never reaches the API. | The owner's tests, through the real caller (AGENTS.md "Test through the real caller"); `pnpm hermes:contract` for gateway behavior. | A test guards one path; it does not stop a second copy elsewhere. |
| 5. Comment at the trap | Only the code that invites the mistake can warn about it, and no check can recognize it. | A comment or JSDoc on that symbol, stating the invariant (AGENTS.md "Comments"). | Read only by an agent that opens that file. |
| 6. Reference | The class is a judgment call inside one domain. | The owning reference's procedure or its topics, with a routing eval case. | Read only when the reference is selected; nothing fails when it is skipped. |
| 7. `AGENTS.md` rule | The judgment call is repository-wide. | A titled rule in `AGENTS.md` and a scenario in `tooling/scripts/evals/agents-md.json` that cites it. | Every session loads it; length dilutes every other rule. |

## Writing the refusal

A validator or guard message names the replacement, not only the violation: "call the Novogent API through the typed client from `@novogent/api`", "copy the file aside instead of `git stash`". An agent repairs exactly what the message tells it, so a message that only says "not allowed" invites a workaround.

## Baselines

A baseline lists the occurrences that existed when the check was added, and it only shrinks. Regenerate it through the check's own write mode, never by hand. Do not add a per-line suppression comment, an expiry date or an allowlist beside it; a real exception is a defect in the check's pattern.

## When the level above fails

Record the reason in the report in one line per level, for example "types: the bad call passes a valid profile name, so no type can tell a checked name from an unchecked one". "It was faster" is not a reason.
