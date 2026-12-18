# Review method

How an interface review is calibrated, routed to the domain skills, ranked and consolidated, for both surface and change scopes.

## Evidence, not taste

Press hard on the escalation triggers and leave deliberate project choices alone. A trigger is a failure whatever the style guide says. A density, radius or voice you merely disagree with is not a finding.

The bar for reporting is evidence. The bar for `Approve` is that you inspected what you claim to have inspected.

## Resolve the scope first

For a surface review, infer the screen, flow, feature or repository scope from the request and current workspace. State the resolved scope in the output.

Cover all of it in every domain, including the empty, loading, error and narrow-width states where they exist.

When the scope is too large to inspect credibly, narrow it to one complete flow. Take the one the request centers on, or failing that the entry path every user must pass through. State the boundary and what it excluded. Never imply uninspected surfaces were reviewed.

## A change uses the change scope

A request naming a branch, pull request, commit range, staged work or named uncommitted paths is a change review. Resolve it with [change scope](change-scope.md) and [scope resolution](scope-resolution.md), never by guessing a diff, because a guessed diff gives the report a scope nobody can check.

Everything below applies to a change review too. The cap and the verdict cover `Introduced` and `Regression` findings only, so a change whose only findings are `Pre-existing` is an `Approve`.

## Recon before judgment

Novogent's stack is fixed: React 19 with TanStack Router in `apps/web`, Tailwind 4 over the `--ng-*` tokens in `packages/tokens`, the shared components in `packages/ui`, Expo with Uniwind in `apps/native`, translations in `packages/i18n`, and the smoke harness in `tooling/e2e` for rendered evidence at 1280, 768 and 390 pixels in light and dark and in both languages. Write every fix in that idiom.

Its written interface conventions are AGENTS.md "Design comes from the tokens", "UI completion", "Done means every platform", "No literal UI text" and "Human words on main screens", the [design system](../../ng-web-ui/references/design-system.md), the [motion reference](../../ng-web-ui/references/motion.md), [ADR-050](../../ng-accessibility/decisions/050-accessibility-conformance-target.md) and [interface writing](../../ng-ux/references/ux-writing.md). Read the ones the scope touches and name them in the scope block.

A documented convention settles matters of taste but never excuses a trigger or a domain rule violation. What it changes is **where** you report. When a guideline or shared token is the cause, report it once against that source, with the components as its locations.

## Use domain skills as the sources of truth

Load every owning skill below and complete each domain review before consolidation. Review in this order so foundational failures are not hidden by polish:

1. `ng-accessibility`
2. `ng-layout`
3. `ng-ux`
4. `ng-typography`
5. `ng-colors`
6. `ng-ui-polish`
7. Platform presentation, against the design system, the Bot face and the root contract's presentation rules, owned by `ng-web-ui`

Add `ng-mobile` when the scope holds a native screen. `ng-ux` reviews the copy through its interface copy reference.

From each, take its principles, its references and its verification checks. Its severity ladder and its format are for standalone use; the ones in this file replace them.

If an owning skill is unavailable, mark that domain `Not reviewed`, name it and continue with the rest. Do not recreate its rules from memory, substitute a neighbour or claim holistic coverage.

When two skills appear to cover one issue, assign it to the owner of the underlying rule and note secondary effects in the **Why** cell.

## Verify what can be verified

Run the safe, relevant checks the project offers: the page's `pnpm smoke` spec, which starts its own isolated stack on the development Hermes and whose axe scan fails on a finding, the validators (`pnpm validate:staged` or the scoped run) for `design-token-bypass`, `hardcoded-user-text`, `translation-key-resolution` and `locale-parity`, and a keyboard walk. Report the exact command or interaction and its result. Never start the maintainer's dev servers and never create a worktree without the maintainer's approval (AGENTS.md "No isolated worktrees without approval"). A check you cannot run is **Not verified**, never a finding.

## Require evidence

Every finding cites `path/to/file:line` and shows the current implementation. When runtime behavior determines the result, source alone cannot support a visual finding and a screenshot alone cannot support a code finding.

## Rank by user impact

Use the [ng-review severity scale](../../ng-review/references/review-dimensions.md#severity), so an interface review and a multi-concern review rank alike. Interface findings use its lower three levels:

- `High`: blocks a task, misleads the user, hides content or controls, causes data-loss risk or creates a repeated systemic failure.
- `Medium`: meaningfully harms comprehension, efficiency, adaptability or consistency.
- `Low`: isolated polish with limited task impact.

A finding that also exposes a secret, renders untrusted Bot output as markup or loses a person's data is `Critical` and belongs to `ng-review`'s owners as well.

Within a severity, rank by how many places the finding reaches and how much one fix buys. A token or shared-component fix outranks the same symptom in one leaf.

**Escalation triggers.** Once the owning skill confirms one of these, it is `High` on sight, never averaged down because the surface is minor:

- An interactive control with no accessible name.
- A keyboard-reachable control with no visible focus indicator.
- A control or path reachable by pointer but not by keyboard.
- Motion or auto-playing content that ignores `prefers-reduced-motion`.
- Content or a control clipped, overlapped or unreachable at 320px width or 200% zoom.
- Body or control text whose rendered contrast pair fails its required ratio.
- State or meaning carried by color alone.
- A destructive action with no undo, audit record or distinct treatment (AGENTS.md "Minimum verification is the product default" prefers a record plus undo to a confirmation dialog).
- Truncated content with no way to reach the full value.
- Content or a control reachable only past a scroll edge or behind a disclosure that has no visible cue.
- An error that names no way to recover from it.
- A semantic color used against its meaning, such as the danger hue on a non-destructive action, or the Bot accent used as a status.
- A state change carried by motion alone, with no color, icon or label left behind when the animation does not run.

Triggers rank above every other finding. When more fire than the cap allows, list them first and say how many the cap excluded. A cap may shorten a report; it may never be why a blocker went unreported.

These set severity, not new rules. The owning skill decides whether the symptom is present; this list decides what it costs.

## Prefer the cheaper fix

Severity says how bad a finding is; this says which fix to propose. When more than one would work, take the earliest that does:

1. **Delete.** A separator that space would carry, an animation on a high-frequency interaction, an ARIA attribute a native element makes redundant, a ramp nothing imports.
2. **Use the platform.** The native element, the native control or the browser's own focus ring, in place of a custom rebuild.
3. **Reuse what the project has.** An existing token, spacing step or motion curve, before any new value.
4. **Correct the value.** The wrong easing, radius, gap or contrast pair, using the exact value the owning skill gives.
5. **Add.** A new token, a wrapper, a media query, an ARIA attribute the platform cannot supply.

When the code under review adds what **Delete** would fix, that is a finding, and its **After** is the deletion.

## Consolidate systemic findings

One root cause is one finding, with every confirmed location in the same row. Report at most 15 findings. Never pad toward the cap; a short review or no findings is a valid result.

## Review without mutating by default

Treat a review request as read-only. Do not edit source unless the user also asks you to implement the findings. When they do, keep the consolidated report as the change scope, fix each finding at its semantic owner under the root rules with one commit per logical fix, and re-run the relevant verification afterward.

## Before you finish

| Mistake                                                                             | Fix                                                                   |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| A separate findings section per domain                                              | Merge them into one table ranked by severity, then reach              |
| A rendering claim whose only evidence is source                                     | Inspect the rendered state, or mark it **Not verified**               |
| A missing accessible name or focus ring rated `Medium` because the surface is minor | Triggers are `High` on sight                                          |
| A coverage row whose evidence cell names no file, component or check                | Inspect that domain, or mark it `Not reviewed` with the reason        |
| A domain marked `Clear` although its skill never loaded                             | Mark it `Not reviewed` and name the skill                             |
| The same symptom in several rows, one per component                                 | One row against the shared token or component, listing every location |
| An **After** that adds a wrapper, token or ARIA attribute                           | Check whether a deletion or the native element fixes it first         |
| A fix written in a library or styling system the project does not use               | Rewrite it in the project's own idiom                                 |
