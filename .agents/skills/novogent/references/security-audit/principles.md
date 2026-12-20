# Audit principles

Find vulnerabilities that violate a real trust boundary, then give owners the source evidence, safe reproduction, priority and smallest effective fix. The audit is defensive and source-first. A candidate without a concrete affected principal, resource or security outcome is not a confirmed finding.

## Require a boundary and result

For every candidate, name the lower-trust principal, the accepted input or action, the intended control, the crossed boundary, the affected principal or resource, and the concrete observed or owner-observable result. Do not elevate a missing best practice, guessed deployment behavior, generic parser crash or self-impact into a security finding.

## Use bounded local evidence

Static analysis establishes the source path. Sandboxed local tests settle behavior when every execution control in [audit setup](audit-setup.md) is available: a minimal function harness, an existing unit test, a small parser fixture, a dummy-tenant integration test, a locally rendered configuration or a bounded isolated-loopback client. Stop at a wrong return value, an unauthorized dummy record, a sanitizer finding, a policy difference or another minimum effect. Do not extend the local check beyond the minimum boundary result or produce persistence, post-fault or concealment material.

## Respect source visibility

Deployment controls, proxy behavior, provider settings, browser headers, identity policy, broker ACLs, packaging and topology are real controls. When one is required and absent from the repository, assume neither its presence nor its absence. Use `needs_validation` with the exact missing fact and a safe owner-observed or local plan.

## Separate priority from certainty

Only `confirmed` records receive severity. Likelihood and impact reflect the demonstrated conditions and result, and overall severity cannot exceed demonstrated impact. `needs_validation` means a specific source-grounded boundary hypothesis is blocked; it is not a low-confidence confirmed vulnerability, and it has no severity.

Calibrate overall severity with these anchors, which `report-schema.json` enforces as the `findings.json` vocabulary:

- **critical**: an unauthenticated actor gains code execution, full data-store access or takeover of arbitrary accounts.
- **high**: an actor fully defeats an explicit security control with real consequences: authentication bypass, cross-tenant read or write, stored script execution affecting other users, authenticated code execution, or an unauthenticated remote stop of a shared service.
- **medium**: a real boundary violation with limited blast radius, uncommon preconditions, or consequences confined to a narrow resource set.
- **low**: disclosure of non-secret internals, or an effect requiring sustained effort for minimal gain.
- **informational**: a confirmed but minimal-impact observation, useful mainly as a prerequisite inside a larger finding.

To separate high from medium, ask whether the demonstrated result fully defeats an explicit control for an action with real consequences, or only weakens it. If you cannot state the concrete damage, the severity is lower than it feels.

## Recommend the smallest effective source fix

For each confirmed finding, identify the invariant the code must enforce and the narrowest source change that enforces it at the last trusted decision point. Prefer specific repository-relative changes and regression tests over generic hardening advice. In Novogent the last trusted decision point is the control's semantic owner (AGENTS.md "Fix at the semantic owner"), so a fix that adds a caller-local check beside a shared control is not the smallest effective fix. The audit describes fixes; it does not modify target source.

## Anti-patterns

1. Checklist deviations presented as vulnerabilities.
2. Defense-in-depth advice with no reachable boundary violation.
3. Live or shared-environment testing where bounded local evidence is insufficient.
4. Guessing provider, proxy, browser, identity or deployment behavior not present in source.
5. Treating intended same-principal authority or self-impact as a cross-boundary result.
6. Reporting a parser or runtime effect stronger than the observed effect.
7. Emitting prose-only hunter results that cannot be deduplicated or verified.
8. Re-reporting carried same-source prior confirmed records, or using them as exemplars that anchor the hunt.
9. Assigning severity to `needs_validation` records.
10. Writing the report before independent verification, or letting prose and JSON disagree.
