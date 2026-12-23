# Orchestrated delegation

## Scope

Use when a session agent decides whether to hand a unit of work to a worker agent, writes the brief for one, chooses the worker's model by the unit's difficulty, or reviews a worker's result; also when an agent has received a brief and needs its limits. Covers delegable work classes, the self-contained brief, diff-based review and taking a unit over after a failure. A commit the session agent makes itself uses [commit](commit.md); stored task records use [work](work.md).

Inputs are the requested outcome, the candidate unit, the paths it touches, the check that verifies it, and the harness's worker facility. Output is a brief, a reviewed result that is accepted or taken over, or, for a worker, a report inside its brief. Roles follow the root contract's "Orchestrate and review the diff": an agent that received a brief is a worker; every other session agent is the orchestrator.

## Procedure

1. Classify the unit. It is delegable when all three hold: its scope is bounded to named paths nobody else in the session edits; its result is verifiable by a pattern check plus one owned command (a sweep across many files, an audit with a fixed question, tests or fixtures against a stated contract, a migration through its owning tool, a commit of finished paths); the brief can be written without the conversation. Otherwise do it yourself: judgment work reviewed as deeply as it is written saves nothing. When one deterministic script can process every unit, write it and run it yourself instead of delegating the units: the script is the artifact a reviewer reruns. Keep it in the session scratchpad unless the work outlives the session.
2. Write the brief from [the template](delegation/brief-template.md): role, outcome, purpose, owned paths, forbidden actions, required evidence, report shape, and the fixed conduct paragraph unchanged. Quote the contract titles the worker must stop at. Never paste credentials or `.env` values, and never point a worker at a production Hermes home ("Never develop against a Hermes that runs a real company").
3. Choose the worker's model by the unit's difficulty from [the harness notes](delegation/harnesses.md): the general-purpose model for general work, the strong model for a unit that decides inside its bounded scope, the strongest for a unit whose wrong result is expensive or hard to see in review. The session's own model sets no bound; pick a stronger or a weaker one as the unit needs.
4. Start it and record the unit with its owned paths in the session plan. Do not edit those paths while the worker runs. Keep one heavy check at a time across all workers ("One heavy check at a time"). Workers write and typecheck smoke specs but never run `pnpm smoke`; run all affected specs yourself, once, after the last unit is reviewed ("Ship fast, verify once").
5. Review the result as data. Run `git status --short` and `git diff -- <owned paths>`; confirm nothing outside the owned paths changed. For a mechanical class scan the diff by pattern and rerun one check yourself (`pnpm deps:check`, the owner's test, `pnpm agents:check`); for anything else read the diff in full. Compare each claim in the report with what you observed.
6. Accept, correct or take over. Make a small correction yourself. After a report of blocked, an unresolved question, or two failures for the same reason, take the unit over with what the worker learned; do not send the same brief again.
7. As a worker: read the brief and the contract, act only on the owned paths, run only the checks the brief names, stop at any boundary or unresolved question and report it with the state you left, and report in the requested shape with observed facts first.

## References

- [Brief template](delegation/brief-template.md): read when writing a brief; [brief examples](delegation/brief-examples.md) when the unit's class has no brief in this session yet.
- [Harness notes](delegation/harnesses.md): read when choosing the worker's model or when the harness's delegation facility differs from the one described.
- [commit](commit.md) for a commit the session agent performs itself; [work](work.md) when the unit is a stored task record.

## Failure handling

- If a worker changed paths outside its brief, treat those hunks as shared work: review them separately and leave them out of the unit unless they belong to it.
- If a report claims a check ran and the diff or your rerun disagrees, the report is wrong; record what you observed and correct or take over.
- If a worker asks a question, it has reached a boundary: answer by taking the unit over or by narrowing the brief, never through a second worker.
- If the harness has no worker facility, the orchestrator does the unit; the classes above still say what could have been delegated.
- If a hook refused the worker (`pnpm hooks:report`), the refusal is evidence about the brief, not a reason to weaken the guard.

## Completion

The unit's outcome is observable through its real check, every changed path is inside the brief, the orchestrator has reviewed the diff at the depth of the work class and rerun one check, and every claim in the report matches observation. A report accepted on its wording alone, or a change outside the owned paths, leaves the unit incomplete.

## Decisions

- [ADR-042: Orchestrated delegation](../decisions/042-orchestrated-delegation.md), Accepted.
