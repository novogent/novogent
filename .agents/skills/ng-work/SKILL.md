---
name: ng-work
description: "Use when turning Novogent requirements into scoped briefs, implementation specs, dependency-ordered vertical slices or handoffs, when planning a new product module through its build cycle, and when explicitly authorized to create, claim, resume, release or close local docs/work plan/task records. Preserve scope, ownership, hashes and required evidence through the real work CLI. Keep ordinary planning in the session unless records are requested; commits keep their existing owner."
---

# Scoped work and continuity

## Scope

Inputs are the requested outcome, accepted decisions, actor/session identity, existing brief or record ID if any, authorization, and proof floor. Produce an executable brief, dependency plan, or resumption checkpoint. Mutate stored records only when requested under the [work contract](../../../docs/work/README.md).

## Procedure

1. Determine whether the request is analysis, implementation, in-session planning, or authorized record work. Read the current brief and source before inferring scope from a title. A task ID does not grant application or publishing authority.
2. Resolve consequential unknowns with the relevant domain owner. State the actor (the company owner, a person on the team or a Bot), the surfaces that show the feature, inputs, outputs, supported variation, failure behavior, and actual caller. For a new product module follow the [module build cycle](references/module-cycle.md). Keep accepted requirements visible while narrowing the implementation unit.
3. Define the brief's observable acceptance and verification before execution. Name required positive and negative proof on every platform the change reaches, integration result, recovery needs, and any unresolved decision that prevents readiness.
4. Split larger work into independently usable vertical slices. Give each slice bounded file ownership, dependencies, and consumer-level acceptance. Keep shared contracts and their migrated callers coherent rather than producing disconnected layers.
5. If records are requested, read [the lifecycle reference](references/record-lifecycle.md) and the current `docs/work/README.md`. Use the real CLI for metadata and lifecycle. Inspect current owner, dependencies, parent plan, and hash before claiming or changing a record.
6. On resumption, reread Notes, current source, checkout status, record state, and evidence. Reconcile changed files and authorization before replaying commands. Read-only `next` identifies runnable work but does not claim it.
7. Before closing, compare every acceptance condition with actual proof. Update Evidence and Notes with the correct proof level, then transition using the latest hash. When closing surfaced a lesson that source cannot yield (a trap, a rejected alternative or a routine decision later sessions must not reverse), record it with `pnpm ctx remember`; the [memory contract](../../../docs/memory/README.md) defines what qualifies and what belongs to the index instead. A plan needs its own integration evidence beyond member status.
8. For handoff, capture objective, completed changes, dirty-file ownership, decisions, authority, exact checks, blockers, and next action. For an active record, save Notes before releasing it with a reason. Otherwise keep the checkpoint in the conversation.

## References

- Briefs, specs, or slice boundaries: [Executable scope](references/briefs-slices.md).
- A new product module, from stories to screenshots: [Module build cycle](references/module-cycle.md).
- Authorized creation, claim, resume, closure, or recovery: [Record lifecycle](references/record-lifecycle.md).
- If proof selection is unresolved, use [ng-verification](../ng-verification/SKILL.md). For an architectural choice use [ng-architecture](../ng-architecture/SKILL.md). The existing [commit-work](../commit-work/SKILL.md) owns requested staging and commits.

## Failure handling

- If scope or proof is incomplete, keep the unit in planning or draft and name the missing decision. Do not manufacture readiness from placeholders.
- On stale hash or uncertain publication, reread state and history before retrying. Creation is not idempotent by title, so inspect for an already created record after lost output.
- On owner conflict or held lock, preserve the claim. Follow the work contract's recovery process; elapsed time is not evidence that a writer stopped.
- If a dependency is cancelled or a required proof is unavailable (an iOS simulator when no Mac is at hand, for one), keep the affected outcome open and name the gap. Replanning requires the contract's transition and reason, not weakened acceptance.

## Completion

A brief is complete when another executor can identify the caller, owned files, dependencies, failure behavior, and required evidence without inventing product policy. Ordinary record work requires the requested CLI result, readback of state/hash, and the applicable work-record check. Report naturally encountered conflicts truthfully. Execute stale-hash and foreign-owner rejection cases only when changing the work tooling, using isolated fixtures rather than shared records.

## Decisions

- [ADR-040: One agent contract and skill-owned decisions](decisions/040-agent-operated-repository.md), Accepted.
