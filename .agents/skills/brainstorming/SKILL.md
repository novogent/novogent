---
name: brainstorming
description: "Use when exploring an unclear product outcome or comparing competing approaches before an implementation brief exists. Resolve the smallest consequential unknowns through a focused discussion. For a defined Novogent ownership, runtime, or shared-contract decision, use ng-architecture; routine implementation within accepted scope does not need an exploration phase."
---

# Choose a design

Use when a requested feature or behavior needs a design choice before implementation.

Read the original request, current answers, and relevant source. For Novogent decisions, follow [ADR-040](../ng-work/decisions/040-agent-operated-repository.md) and [ADR-041](../ng-verification/decisions/041-reachability-over-structure.md) when their scope applies, and the [Hermes-first ladder](../ng-hermes/SKILL.md) before proposing a capability Hermes may already offer.

Act: resolve the smallest set of real design choices, record their outcome in the existing authority and continue the authorized work.

## Procedure

1. State the actor's observable outcome, intended actor (the company owner, a person on the team or a Bot) and the surfaces that show it and the trigger that must reach it. Apply the root clarification rule ("Identify the requested outcome") if the actor or surfaces are unresolved. Separate an explicit requirement from an inferred preference. Inspect the nearest producer, consumer and existing contract before proposing structure. When a choice depends on external facts, such as provider limits, library behavior at our version or market data, gather them with [ng-research](../ng-research/SKILL.md) first.
2. Identify the decision that can change the implementation: semantic owner, extension seam, behavior/default or migration boundary. If source and the accepted contract already decide it, reuse that decision; do not manufacture alternatives for ceremony.
3. For a defined Novogent ownership, runtime-boundary, or shared-contract decision, use [ng-architecture](../ng-architecture/SKILL.md). Mark applicable axes (clients, languages, themes) and invalid combinations before comparing options. A declared requirement survives even when only one consumer exists.
4. Name the success signal and guardrails from the [product catalog](../../../docs/product/README.md) that the outcome should move. Compare viable options against correctness, value to the company owner measured by that signal, ease of use, the work left to people, isolation, resource cost and undo. Include useful functional/visual refinements beyond the literal request under the root initiative rule. Present each alternative's strongest form. Prefer one complete shared owner; use bounded configuration for meaningful variation rather than speculative complexity. Take scope, limits and defaults from the capability, never from one installation ("Build for every installation").
5. Before committing to the leading option, run a pre-mortem: assume it failed six months after release and name the two or three most likely causes (an installation or client it does not fit, a load or data size it does not survive, a Hermes or provider behavior it ignores, a workflow it makes harder for the company owner). Map the second-order effect of each: which owner, caller, stored data or stream payload the choice forces to change. Mark whether the choice is reversible by a code change or locks in stored data, a published contract or an external effect; an irreversible choice needs the stronger evidence. Adjust the option or record the risk with its trigger.
6. Choose routine engineering details autonomously. If a durable architectural decision is needed, follow the [decision contract](../../README.md#architecture-decisions). Ask only for a consequential input that source cannot resolve, an explicit review requested by the user, or an unapproved reserved action.
7. Name the real caller, registration, failure path, and acceptance before coding. Use [ng-work](../ng-work/SKILL.md) when the result needs an executable brief or dependency-ordered slices. Keep ordinary planning in the session; implementation proceeds only within the requested scope.

## Output and boundaries

Use the [design brief](templates/design-brief.md) as a completion check, not a requirement to create another file. Architecture belongs in its ADR. For authorized work records, choices belong in Notes and actual verification in Evidence. Keep session-only decisions in the conversation.

A design is ready when the selected approach meets the request, explicit variation remains intact, the relevant reachers and proof are named, and no routine uncertainty is being left for the maintainer to decide. A request for design only ends with that concrete design; a request to build proceeds to implementation without another approval round. No automatic commits, publication, remote task creation or model selection is implied.
