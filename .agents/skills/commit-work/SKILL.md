---
name: commit-work
description: "Use when the maintainer requests a Novogent commit message, staging or commit creation, or when a finished logical change is due for its commit under the root contract, especially when the scope involves selected hunks, shared generated artifacts, multiple coherent changes or unrelated work already staged in the same checkout."
---

# Commit work

## Authority

- [ADR-040](../ng-work/decisions/040-agent-operated-repository.md).
- [ADR-041](../ng-verification/decisions/041-reachability-over-structure.md).

## Inputs and authorization

Resolve the requested action and scope from the current task and conversation: preparing a message, staging selected work, creating commit(s), or a broader explicitly authorized publication flow. A message-only request does not authorize staging/committing; a commit request normally includes reversible staging/review of that intended unit. Do not ask again for action already authorized.

Resolve the accepted scope and existing Git conventions under the root contract. `main` is the only long-lived branch (AGENTS.md "Push a green main only"); commit on the current branch and create another only when the maintainer asks, under the name given. Do not create a branch merely to write a message or infer permission to publish from a commit request.

## Prepare the complete unit

1. **Inspect current state.** Use `git status --short`, intended paths' unstaged diff and `git diff --cached --name-status`. Record what was already staged and which changes belong to concurrent work. Read affected artifacts before editing/staging.
2. **Choose coherent commit boundaries.** Group by independently reviewable behavior/contract. Keep source, callers, registrations, required generated files/migrations, tests and affected ADR/rules together when separating them would create an incomplete intermediate state. Do not mechanically split backend from frontend or tests from production code. Unrelated changes can be separate commits when that is within the request.
3. **Complete authorized preparation.** Resolve in-scope incomplete work and routine conflicts without discarding others' edits. Existing task acceptance, reachability and platform and language variation remain required; a commit is not a way to declare an unfinished capability delivered. If the request specifically commits a partial checkpoint, preserve and describe its incomplete status truthfully.
4. **Verify before committing.** Run the applicable owner checks and root gates, serially across agents; `pnpm ctx impact --staged` names the package typechecks and test files that reach the staged change. Use [ng-verification](../ng-verification/SKILL.md) when evidence selection or a diagnostic needs investigation. Do not run a build/service or root test/typecheck sweep as a convenient check. Do not repeat already-green checks without a relevant change; commit hooks may independently enforce their required gates.

## Stage and inspect

Stage explicit owned paths, or selected hunks when a file contains unrelated work. Use `git add -p -- <path>` only when the intended hunk can be selected reliably. For over-staging caused by this task, `git restore --staged -- <path>` changes the index without discarding working-tree changes; do not unstage another agent's work as cleanup.

Inspect `git diff --cached --name-status`, `git diff --cached --check` and the actual staged diff before the commit. Compare it with the requested scope and initial staged state. Verify no secret/token/private environment data, unrelated formatting or generated output enters the unit. Avoid printing secret values in reports; stop and remove only the unintended owned staging if discovered.

Other agents commit from the same index at any moment, and their commit takes whatever is staged, yours included. Stage in the same command as the commit rather than in an earlier call, and afterwards confirm with `git show --stat HEAD` that the commit holds your paths under your message; when another agent's commit took them, report its hash instead of committing again. When unrelated paths are already staged, a bare `git commit` would include them. For a whole-file owned change whose entire working-tree content is intended, the supported `git commit --only -- <owned-paths>` path selection can isolate that commit while leaving unrelated index entries in place. Review `git diff HEAD -- <owned-paths>` and `git commit --dry-run --only -- <owned-paths>` first, then use the same exact path set with the message for the authorized commit. Recheck the resulting commit and preserved unrelated index state afterward. `--only` takes the named files' working-tree content, so it is unsuitable for a file containing unrelated hunks or incoherent mixed generated state. It does not bypass hooks or authorize new content.

If unrelated pre-existing staged changes make the commit boundary unsafe, do not commit them or silently rewrite their index state. Complete the reviewable owned preparation, identify the exact blocking boundary and coordinate with its owner/current authorization. There is no blanket permission to commit all dirty work.

Generated artifacts (the route tree, the environment modules, the better-auth schema, Drizzle migrations and the lockfile) come from their owning tools and must agree with combined intended inputs ("Generate through the owning tool"). Review the full generated diff; do not hand-edit or partially stage a generated file into a state that omits another required declaration. A mixed generated artifact may require coordinating a coherent unit before committing.

## Message and commit

Use [commit message template](references/commit-message-template.md). Conventional Commits are enforced by commitlint in the commit-msg hook. Lead with the concrete resulting behavior and why it changed; a commit that adds a capability names the Hermes-first rung it checked (AGENTS.md "Hermes first, for capabilities"); include a meaningful scope and breaking-contract footer only when applicable. Omit abandoned approaches, session narration and unsupported runtime claims, outside product names and emoji.

For multiline messages, write the exact text to an owned temporary body file and pass it with `git commit -F <body-file>`; preserve actual newlines and avoid shell interpolation of user text. For a short subject, a correctly quoted `git commit -m` is suitable. A message-only request ends with the proposed message and does not execute commit.

Create the authorized commit only after the staged boundary and required preparation are correct. Let hooks run. Read `.husky/pre-commit` and `.husky/commit-msg` for actual wiring; hook declarations do not prove every host integration is active. Do not amend history, skip hooks, change guards or suggest another command surface to bypass rejection. A hook failure is a failed commit until Git state confirms otherwise.

## After commit and failure handling

Inspect the resulting commit hash, summary/diff boundary and `git status --short`. Verify the intended paths landed and unrelated work remains. Continue additional requested coherent commits using the same process. A successful local commit is not a push, merge, deployment, migration receipt or runtime verification.

On a failing gate, fix the in-scope cause and retry after relevant verification. Report an automatic approval/guard rejection with the exact action and stated reason; do not route around it. If a required action genuinely needs missing authorization, first finish reversible preparation and present the concrete remaining decision, preserving authorization already given.

## Deliverable

Return commit hash/subject for each created commit (or the requested message only), a concise description of the intended behavior, actual verification and material remaining work. Name an incomplete task/proof floor when applicable. Do not list every routine shell command or create an unsolicited completion document.
