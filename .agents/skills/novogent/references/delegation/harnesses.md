# Harness notes

The [delegation](../delegation.md) procedure defines three difficulty levels; this file names the model that fills each level per harness, so the root contract and the procedure name no vendor's model and hold across harnesses and model generations. Verify a harness's current facility against its own documentation before relying on a detail below.

| Level           | Unit                                                 | Claude Code `model` |
| --------------- | ---------------------------------------------------- | ------------------- |
| General-purpose | General work with a pattern-checkable result         | `sonnet`            |
| Strong          | Decides inside its bounded scope                     | `opus`              |
| Strongest       | A wrong result is expensive or hard to see in review | `fable`             |

The levels apply to units that already passed the procedure's first step; a harder level never makes judgment work delegable.

- General-purpose: a sweep across many files, a lookup, an audit with a fixed question, fixtures against a stated contract, a migration through its owning tool, a commit of finished paths.
- Strong: an implementation slice against a stated spec, a fix whose cause is known, a review of a diff against named checks.
- Strongest: a diagnosis with a fixed question that a reproduction confirms, reasoning about authentication, gateway tickets, remote access or concurrency, an adversarial check that tries to disprove a finding.

The session's own model is not part of the choice: a session on the strongest model starts a `sonnet` worker for general work, and a session on a general-purpose model starts a `fable` worker for a unit at the strongest level.

## Claude Code

- The facility is the `Agent` tool. Pass `model` on every call: an omitted `model` falls through the agent definition's `model` and the `CLAUDE_CODE_SUBAGENT_MODEL` environment variable to the session's model, so the level would be decided by configuration instead of by the unit.
- A `fork` always runs on the session's model and ignores `model`, so a worker whose model was chosen is a fresh agent, never a fork.
- `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` makes the harness ignore the per-call `model`. Report it to the maintainer instead of working around it.
- Effort: a worker on the session's model without an `effort` of its own runs at the session's effort level; on another model the session's level does not apply. Set `effort` only when the maintainer asks. The conduct block in the brief covers the failures at both ends of the effort range.
- Workers read `AGENTS.md`, run under the same `.claude/settings.json` hooks, and their refusals land in `pnpm hooks:report` under the parent session. Agent definitions under `.claude/agents` are not used; [delegation](../delegation.md) is the procedure.

## Codex, Cursor and others

Their own sub-task or agent facility takes the same roles, brief and difficulty levels, filled by that harness's own models from its strongest to its general-purpose one. Confirm that the worker receives the root contract and that the git safety rules are enforced for it; if either is missing, restate the boundaries in the brief and review the diff in full.

A worker that needs a decision reports and stops, and the orchestrator decides.
