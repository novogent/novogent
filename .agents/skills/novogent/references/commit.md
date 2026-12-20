# Commit work

## Scope

Use when the maintainer requests a commit message, staging or a commit, or when a finished logical change is due for its commit under AGENTS.md "Commit as work completes". It matters most when the scope holds selected hunks, shared generated artifacts, several coherent changes, or unrelated work already staged in the same checkout.

Inputs are the accepted scope, the current index and working tree, and what the request authorizes: preparing a message, staging selected work, creating commits, or a broader publication flow. Output is the created commits, or only the message when that is the request. A commit request includes reversible staging and review of the intended unit, so do not ask again for it.

Commit on the current branch. `main` is the only long-lived branch (AGENTS.md "Push a green main only"); create another only when the maintainer asks, under the name given. A commit request never authorizes publication.

## Procedure

1. **Inspect the current state.** Use `git status --short`, the unstaged diff of the intended paths and `git diff --cached --name-status`. Record what was already staged and which changes belong to concurrent work.
2. **Choose the boundaries.** Group by independently reviewable behavior or contract. Keep source, callers, registrations, generated files, migrations, tests and the affected decisions and rules together when separating them would leave an incomplete intermediate state. Do not split backend from frontend, or tests from production code, by habit. Unrelated fixes get their own commits.
3. **Complete the unit.** Resolve in-scope incomplete work and routine conflicts without discarding others' edits. A commit does not declare an unfinished capability delivered: when the request commits a partial checkpoint, describe it as one.
4. **Verify once.** Run the owner checks the finished unit needs (AGENTS.md "Ship fast, verify once"), one at a time; `pnpm ctx impact --staged` names them. Use [verification](verification.md) when evidence selection or a diagnostic needs investigation. Do not repeat a green check without a relevant change.
5. **Stage only your work.** Name explicit owned paths, or selected hunks when a file holds unrelated work. Use `git add -p -- <path>` only when it selects the intended hunk reliably.
6. **Inspect the staged diff.** Read `git diff --cached --name-status`, `git diff --cached --check` and the diff itself, and compare them with the scope and the initial staged state. No secret, private environment data, outside product name, unrelated formatting or foreign generated output enters the unit.
7. **Write the message** with the [commit message template](commit/message-template.md); commitlint enforces the form in the commit-msg hook. Lead with the resulting behavior and why it changed. A commit that adds a capability names the Hermes rung it checked (AGENTS.md "Hermes first, for capabilities"). Omit abandoned approaches, session narration and runtime claims you did not observe. Pass a multiline message as an exact file with `git commit -F <file>`.
8. **Stage and commit in one command.** Other agents commit from the same index at any moment, and their commit takes whatever is staged, yours included. Let the hooks run.
9. **Confirm the result.** Check with `git show --stat HEAD` that the commit holds your paths under your message, and with `git status --short` that unrelated work remains. Continue with the next requested commit the same way.

## References

- Message form, type, scope and breaking-change footer: [commit message template](commit/message-template.md).
- Unrelated paths already staged, a file that mixes contributors, or a mixed generated artifact: [shared index](commit/shared-index.md).

## Failure handling

- A hook failure is a failed commit until the Git state confirms otherwise. Fix the in-scope cause and retry after the relevant check. Never amend history, skip hooks, change a guard or try another command surface to get past a refusal; report its exact action and stated reason.
- When another agent's commit took your staged paths, report its hash instead of committing again.
- When unrelated staged changes make the boundary unsafe, do not commit them and do not rewrite their index state. Finish the reviewable part of your own unit and name the exact blocking boundary.
- When an action needs authorization that is missing, finish the reversible preparation first and present the one remaining decision.

## Completion

Return each commit's hash and subject, or the message alone when that was the request, with the resulting behavior, the checks that ran and the material work that remains. A local commit is not a push, a merge, a deployment, an applied migration or runtime evidence.
