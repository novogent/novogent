---
name: ng-verification
description: "Use when diagnosing a failure whose cause is unknown, or when test design, harness validity, audit coverage, consumer reachability, proof sufficiency, dead-code analysis, or architectural validator diagnostics are the substantive Novogent task. Trace evidence to real callers and detectors. Routine checks accompanying a domain change stay with its domain skill. Read-only review does not authorize repairs or removal."
---

# Consumer-level verification

## Scope

Inputs are the requested behavior or review boundary, changed contracts, actual caller, relevant failure mechanism, and required evidence. Produce a narrow proof plan, verified result, or source-backed finding. The [root contract](../../../AGENTS.md) owns required gates, execution scope, and completion reporting.

## Procedure

1. Fix the review boundary and mode. Identify the requested result, relevant revision or dirty diff, supported variations (web, iOS, Android, desktop; light and dark; Turkish and English), and required proof level before choosing checks. Preserve read-only scope.
2. Trace the initiating screen action, oRPC procedure, event-stream producer, Hermes gateway method, schedule, configuration reader, or CLI command through its router mount to its semantic owner and observable result. Run `pnpm ctx find <words>` for the owner, `pnpm ctx consumers <Symbol>` for the importers of the changed contract, and `pnpm ctx impact <paths>` (or `--staged`, `--since <ref>`) for the declarations the change touches and their callers across packages. Name the connection whose absence would make the feature ineffective.
3. Inspect the owning manifest, test configuration, setup, harness, and selected tests. Run `pnpm ctx recall <path>` for recorded harness and fixture traps before trusting a green run. Confirm collection and infrastructure requirements. Check which session, gateway, database, stream or model behavior the harness replaces.
4. Choose the narrowest test that exposes the failure. Start from the test files and package typechecks `pnpm ctx impact` lists; they reach the change through a call or an import, but a route-tree lookup, a method on a local value or a computed import is not followed, so a missing test there is a gap to close, not proof of no coverage. Assert literal results through the relevant consumer edge and a negative case that prevents the forbidden effect. Keep the behavior under test real and isolate external collaborators.
5. For code audit or removal analysis, use the focused audit reference. Start from `pnpm ctx consumers <Symbol>`, then inspect dynamic/generated discovery, external exports, side effects, and accepted requirements before concluding non-use; an empty consumer list is a prompt to look further, not a removal warrant. Separate missing implementation from missing proof.
6. For validator diagnostics, trace the check ID through registry, runner, detector, and fixture. Confirm target scope, severity, supported syntax, and blind spots before treating a finding or clean result as evidence.
7. Execute only authorized checks and follow root serial-check rules. When runtime, gateway, simulator, device, or restoration proof is required but unavailable, preserve that gap rather than replacing it with types or fixtures.
8. Review each completion claim against actual evidence and its current source revision. State observed commands and outcomes separately from proposed checks, uninspected paths, and unresolved findings.

## References

- A failure whose cause is unknown, or two failed fixes sharing one premise: [Root-cause diagnosis](references/diagnosis.md).
- Tests, collection, harnesses, or failure proof: [Test and caller evidence](references/tests-callers.md).
- Semantic audits, code review, or possible removals: [Audit and non-use](references/audit-non-use.md).
- Architectural diagnostics and detector limits: [Validator analysis](references/validators.md).
- If an identified defect crosses domain ownership, load that domain's skill. For stored acceptance or handoff use [ng-work](../ng-work/SKILL.md).

## Failure handling

- If tests were not collected, dependencies are unavailable, or the command targets the wrong scope, report a verification failure. Do not call an empty or skipped run a pass.
- If a harness bypasses the boundary being claimed, choose another test boundary. Do not certify gateway behavior from a stubbed connection or reachability from a handler called directly.
- If a detector cannot resolve syntax or an import search is inconclusive, trace actual consumers and report uncertainty. Do not add suppression annotations or delete code merely to clear diagnostics.
- If proof remains below acceptance, lead the delivery report with `WARNING!!!`, state what was reached, and name the next concrete evidence step. Do not repair code during a read-only review.
- If `ctx` reports no record for the owner or symbol, it is undiscovered (unexported, outside `apps`/`packages`/`tooling`, or a runtime-only construct); read the source and report the gap. Do not treat the empty result as non-existence.

## Completion

Every conclusion names its caller or detector, scope, positive/negative evidence, and limitation, with `pnpm ctx consumers` as the consumer enumeration and the router mount or generated route as the registration evidence. Behavioral delivery requires the requested observable result and the negative case that exposes the relevant break. Audits identify precise paths and consequences without claiming total coverage beyond inspected units.

## Decisions

- [ADR-041: Consumer-level verification and evidence boundaries](decisions/041-reachability-over-structure.md), Accepted.
