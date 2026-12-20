# ADR-042: Orchestrated delegation

> Status: Accepted
> Date: 2026-11-28
> Basis: The agent-operated repository ([ADR-040](040-agent-operated-repository.md)): a session divides work between its own agent and worker agents, and a worker's model follows the unit's difficulty, not the session's model.
> Evidence: Source review

## Context

Every coding harness the maintainer uses (Claude Code, Codex, Cursor and comparable tools) can start worker agents from a session. Without a rule, an orchestrator's context fills with a worker's exploration, tool output and failed attempts until its own judgment degrades, and a worker that reads the same contract as the session agent behaves as if it owned scope: it delegates further, asks questions nobody answers, or widens the change. Novogent is written entirely by agents, so no human reviews a worker's output unless the orchestrator makes the review happen.

## Decision

A session has one orchestrator and any number of workers, and the role is set by how the agent entered the work: an agent that received a brief is a worker; every other session agent is the orchestrator.

- The orchestrator owns scope, the steps under "Before changing anything", every shared-contract change and the final review. It delegates a unit only when its scope is bounded to paths it can assign exclusively, its result is cheaper to verify than to produce, and the brief can be written without the conversation. Judgment work whose review would cost as much as writing it is done by the orchestrator.
- A brief is self-contained: role, outcome, the purpose the outcome serves, owned paths, forbidden actions, required evidence and report shape. The purpose is what the worker reads when the method does not cover a case. The worker acts inside it and nowhere else; it does not delegate, widen scope, commit unless the brief says so, or ask. An unresolved question or an authorization boundary is reported and the work stops there.
- A worker's report is data. The orchestrator reviews the diff at the depth the work class needs, a pattern check and one rerun for a mechanical result and a full read for anything else, and takes the unit over rather than re-delegating after a worker reports blocked or fails twice.
- The orchestrator picks each worker's model by the unit's difficulty: general work takes a general-purpose model, a unit that decides inside its bounded scope a strong one, and a unit whose wrong result is expensive or hard to see in review the strongest. The session's own model sets no bound. The [delegation](../references/delegation.md) reference defines the levels and its harness notes name the models, so the contract names no vendor's model and holds across harnesses and model generations.
- The hooks bind workers exactly as they bind the orchestrator; a refusal recorded from a worker is evidence about the brief, not a reason to weaken a guard.

The operating rule is repeated in `AGENTS.md` as "Orchestrate and review the diff", the delegation boundary grants standing authorization under it, and the [delegation](../references/delegation.md) reference owns the brief template, the work classes, the harness notes and the review checklist.

## Alternatives and consequences

Harness-specific agent definitions (for example a `.claude/agents` directory) were rejected because the procedure is harness-independent and the Novogent skill carries it to every harness. A Claude Code worker on the session's model without an `effort` of its own runs at the session's effort level, and on another model the session's level does not apply; the brief carries a fixed conduct block that holds the worker to its scope and to a real check at any effort.

Binding a worker to the session's model, or capping it at the session's model, was rejected: general work run on a frontier session's model spends more for no better result, and a hard unit started from a weaker session needs a stronger worker than its orchestrator. The accepted consequence is that the orchestrator judges a unit's difficulty before the work exists; a unit that turns out harder than its level is caught by the review step and taken over.

Doing everything in the orchestrator was rejected for mechanical work: a sweep of many files or a migration through an owning tool costs the orchestrator its context, which is the scarcest resource of a long session, while its result is checked by pattern and one rerun. The consequence accepted is that delegated results are reviewed less deeply than written ones; the work classes limit delegation to results where that difference is small.

## Implementation and evidence

The rule and the delegation boundary are in [AGENTS.md](../../../../AGENTS.md) under "Orchestrate and review the diff" and "Delegation and scheduled work". The procedure is [delegation](../references/delegation.md) with its [brief template](../references/delegation/brief-template.md) and [harness notes](../references/delegation/harnesses.md). The source review covered the root contract and that procedure's files. The hooks that bind workers are built under `tooling/scripts/src/hooks/` and are not exercised by this record.

Not verified: whether a worker in every harness receives the contract automatically, whether a worker can start workers of its own, and any delegated run in this repository. The rule does not depend on either; the brief states the role and the prohibition on delegating.

## Verification

The real caller is the session's agent deciding a unit. A success case is a mechanical unit delivered by a worker inside its owned paths, accepted after the orchestrator's pattern check and rerun. The failure that exposes a broken contract is a worker that changes paths outside its brief, asks a question instead of stopping, or a report whose claimed check disagrees with the rerun; each must be caught by the review step rather than after delivery. `pnpm agents:eval` replays the decision scenarios; `pnpm hooks:report` shows worker refusals; `pnpm skills:check` validates the skill.

## Revisit conditions

A harness whose workers cannot read the contract or cannot be bound by the hooks, or a measured case where delegated output at one difficulty level needed rewriting after review more often than it saved, would reopen this decision.
