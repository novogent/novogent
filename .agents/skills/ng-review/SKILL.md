---
name: ng-review
description: "Use when reviewing a Novogent diff, branch, commit range or pull request across several concerns at once: correctness, API and Hermes contracts, security, data, UI and accessibility on every client, performance, and the evidence behind it. Splits the change by concern, applies each owning skill's checks, verifies every finding and returns them ranked. A single-concern review, such as a threat model or a design critique, uses that owner directly; an unknown failure cause uses ng-verification."
---

# Review a change

## Scope

Inputs are the revision range or diff, the request the change claims to deliver, and whether fixes are wanted. Output is a ranked list of verified findings, each with its path and line, concern, severity, a concrete failure scenario and the owner that fixes it, followed by the concerns reviewed without findings and the evidence the change still lacks. A review does not edit code unless the request asks for fixes.

## Procedure

1. Fix the boundary. Read `git log` and `git diff <base>...<head>` for the range, or the staged or working diff when that is the subject. Note other contributors' uncommitted paths so their hunks are not reviewed as this change. State the request the change serves; a change with no stated request is reviewed against its commit messages.
2. Split the diff by concern with the routing table in [review dimensions](references/review-dimensions.md). Each changed file lands in one or more concerns, and each concern names its owning skill. Load an owner skill only for a concern the diff actually touches.
3. For each concern, review against the owner's Procedure and Completion and against the root "Critical platform constraints". Trace the real caller with `pnpm ctx consumers <Symbol>` and `pnpm ctx impact --since <base>`: a changed contract whose consumers were not updated is a finding even when every changed file looks right. Read `pnpm ctx recall <path>` for recorded traps on the touched paths.
4. Review both directions against the request: every requested outcome has a delivered counterpart, and every changed file has a basis in the request. Check the tests: a negative case through the real caller, no mock replacing the behavior under test, no weakened assertion or check.
5. Collect candidates for coverage. Write every suspected defect as a failure scenario (the input or state, the path it takes, the wrong result), including ones you are unsure of or would rank low. Do not filter by severity or confidence here: a candidate dropped while finding is never verified. A suspicion that cannot be written this way is a question or a style preference, not a candidate.
6. Verify the candidate list in a separate pass once finding is done. For each candidate, read the caller, the test or the guard that would prevent it, and try to disprove it. Keep it as confirmed when the code path shows the failure, as plausible when it depends on runtime state you cannot read, and drop it when a guard already prevents it. For a large range this pass is an audit with a fixed question and can go to a read-only worker under [ng-delegation](../ng-delegation/SKILL.md).
7. Rank by the severity scale in the reference and report findings first. When fixes were requested, fix each confirmed finding at its semantic owner under the root rules, one commit per logical fix, and rerun the narrowest check that proves it.

## References

- [Review dimensions](references/review-dimensions.md): concern routing by path and signal, severity scale, finding format and the questions each concern asks.
- [ng-verification audit and non-use](../ng-verification/references/audit-non-use.md) for removal claims and consumer enumeration.

## Failure handling

- If the range cannot be resolved or the base is ambiguous, review the working diff and state the assumed base.
- If a concern needs runtime evidence the session cannot produce (a simulator, a device, a real Hermes, a real model), report the finding as plausible with the evidence that would confirm it; do not upgrade it to confirmed from reading alone.
- If the diff mixes this change with another contributor's hunks, review only the attributable hunks and name the mixed paths.
- If a finding needs a reserved action to fix (a schema change applied to a real database, a destructive change, publishing), report it with the fix and the authorization it needs.

## Completion

Every changed file is assigned to a concern and every touched concern was reviewed against its owner. Each reported finding has a failure scenario, a verification status and an owner; dropped candidates are not reported. The report names concerns reviewed without findings and the evidence the change still owes, such as an unrun smoke spec, a platform without screenshots or an unrun `pnpm hermes:contract`.

## Decisions

None owned.
