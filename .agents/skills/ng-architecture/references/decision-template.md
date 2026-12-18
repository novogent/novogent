# Decision record template

Create the record in the `decisions/` directory of the skill whose procedure applies it, using the next unused ID in that skill group's range (domain skills 001-039, generic procedures 040-049, interface procedures 050-059). Replace every explanatory instruction below, then add the record to that skill's Decisions section, to the [decision catalog](../../../README.md#decision-catalog), to the find-decisions-by-change table. A proposed record still needs concrete alternatives, source evidence and a decision question.

```markdown
# ADR-NNN: Decision title

> Status: Proposed
> Date: YYYY-MM-DD
> Basis: Name the existing constraint or the unresolved choice and its authority.
> Evidence: Source review

## Context

State the problem, included scope, constraints and required variation.

## Decision

State the selected or proposed contract. Name its owner and affected consumers.
Explain behavior for invalid input, partial failure and recovery where applicable.
For a proposal, name the recommendation and the unresolved acceptance questions.

## Alternatives and consequences

Compare credible alternatives against the same constraints. State the benefit,
cost and operational consequence of the recommendation.

## Implementation and evidence

Link the actual implementation and configuration. Distinguish what exists,
what is missing and what has not been verified. Do not infer execution from a file.

## Verification

Name the real caller, a success case, a failure that exposes a broken contract,
and the required evidence. Identify any command's owning manifest.

## Revisit conditions

Name the requirement or observed result that would change this decision.
```
