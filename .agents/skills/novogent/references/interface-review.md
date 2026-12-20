# Novogent interface review

## Scope

Use when reviewing the interface quality of a Novogent screen, flow or app, or of a change to one (commit range, branch, pull request, staged or named paths), across accessibility, layout, copy, typography, color, UI polish and platform presentation on web and native, returning one ranked report with a Block or Approve verdict. A multi-concern diff review (correctness, security, data) is [review](review.md), which routes its UI concern here; designing a journey is [ux](ux.md).

Inputs are the target and whether fixes are wanted. A surface target is a screen, flow, feature or app; a change target is a commit range, branch, pull request, staged work or named uncommitted paths. Output is one ranked report: the scope block and coverage, the findings, the verification and the verdict. A review is read-only unless the request also asks for fixes.

This reference owns orchestration, change-scope resolution, classification, severity triggers, consolidation, the cap, the format and the verdict. Domain rules belong to [accessibility](accessibility.md), [layout](layout.md), [ux](ux.md) for copy, [typography](typography.md), [colors](colors.md), [ui-polish](ui-polish.md) and [web-ui](web-ui.md) for platform presentation. Correctness, tests, security and performance belong to [review](review.md): name such a concern once, point there and drop it.

## Procedure

1. Resolve the scope. For a surface, cover every state that exists (empty, loading, error, partial, offline, narrow width, both themes, both languages) or narrow to one complete flow and state what was excluded. For a change, resolve it with [change scope](interface-review/change-scope.md) and [scope resolution](interface-review/scope-resolution.md). Another contributor's uncommitted paths and the whole of `main` are never the change by default; with no resolvable change, state the facts and offer routes rather than invent one.
2. Recon the conventions the scope touches, named under "Recon before judgment" in the [review method](interface-review/review-method.md). A documented convention never excuses a trigger; report a shared token's finding once at its source.
3. For a change, expand each changed file to the surfaces it renders in (one hop, two for tokens and shared primitives, at most five consumers, with the cutoff stated). Read every removed line against [removed signals](interface-review/removed-signals.md). Hold the change to its stated intent to find absent states, missing `tr` or `en` keys, a web change with no native counterpart and half-applied variants.
4. Load each domain reference and complete its review in the order the review method lists, so foundational failures are not hidden by polish. Add [mobile](mobile.md) for a native screen. A domain whose reference did not load is `Not reviewed`.
5. Verify what can be verified: the page's `pnpm smoke` spec, the validators and a keyboard walk. A check you cannot run is `Not verified`, never a finding. Never start the maintainer's dev servers, and never create a worktree without the maintainer's approval.
6. Rank and consolidate with the review method: the review severity scale, escalation triggers at `High` on sight, the cheaper fix first, one row per root cause and at most 15 findings with triggers listed first. In a change review give every finding a status; the cap and the verdict cover `Introduced` and `Regression` only, and at most three `Pre-existing` findings follow.
7. Report in the [review format](interface-review/review-format.md). When [review](review.md) routed its Web UI concern here, return the findings in its finding format and let it rank the whole change. When fixes were requested, fix each at its semantic owner, one commit per logical fix, and rerun the narrowest proving check.

## References

- [Review method](interface-review/review-method.md): evidence bar, recon, domain order, verification, severity and triggers, cheaper fix, consolidation and its detection table.
- [Change scope](interface-review/change-scope.md): default resolution in the shared checkout, the no-change offer, blast radius, removed lines, classification, stated intent and the read-only checkout.
- [Scope resolution](interface-review/scope-resolution.md) for targets, pull request refs, awkward repository states, renames, excluded paths and consumer ordering.
- [Removed signals](interface-review/removed-signals.md) for what the `-` side of a hunk can hide and which owner judges it.
- [Review format](interface-review/review-format.md) for the coverage table, findings table, verification, verdict and the change-scoped additions.
- [Review dimensions](review/review-dimensions.md) for the shared severity scale and the multi-concern finding format.

## Failure handling

- If the base is unresolvable or the tree is mid-rebase, mid-merge or mid-cherry-pick, stop and say so; never review a range you cannot name.
- If the diff mixes this change with another contributor's hunks, review only the attributable hunks and name the mixed paths.
- If the smoke stack fails to start or a run is interrupted, keep the source findings and mark rendered claims `Not verified` with the `pnpm smoke <spec>` rerun command.
- If a fix needs a reserved action or touches another contributor's uncommitted hunks, report it with the fix and the authorization it needs.

## Completion

The scope block names the target and its base and head, or the surface and its exclusions. The coverage table gives evidence for every domain or a reason it was not reviewed, and names the platforms and languages the evidence covers. Every finding cites `path:line` with its current code, an actionable replacement and the violated principle, with a status in a change review. The verdict is `Block` while a `High` finding remains and names every domain not reviewed. A review of nothing is never an `Approve`.
