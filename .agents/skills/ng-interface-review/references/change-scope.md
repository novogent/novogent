# Change scope

How a change review resolves its scope, expands it to the surfaces it affects, reads both sides of the diff and classifies every finding.

## The change, not the codebase

The author is asking "did I make this worse?". Report what the change caused and stay mostly quiet about what it merely touched. Three pre-existing findings is a courtesy; thirty is a different review and one nobody asked for.

Read the whole diff before forming an opinion of it. A skimmed diff produces findings about code the next hunk already fixed.

## 1. Resolve the change scope first

The whole invocation is the target, so `/ng-interface-review pr 482` reviews pull request 482. [Scope resolution](scope-resolution.md) holds the accepted targets and how each resolves.

The Novogent checkout is shared and long-lived. `git status` lists other contributors' uncommitted work, and `main` carries every agent's commits. Neither is the change by default, and a range is the change only when the request names it.

With no target supplied, resolve in this order and stop at the first match:

1. This session committed or wrote interface files. Review those commits plus the uncommitted paths this session wrote, stating the commit count and the uncommitted file count separately.
2. The request names `staged` or specific uncommitted paths. Review exactly those, after confirming no other contributor's hunks share them.
3. Neither. There is no change to review, so follow **With no change, ask rather than invent one**.

Record the base commit of the resolved range as `$BASE` and name it in the scope block. Every command in this skill and its references uses it.

Exclude lockfiles, snapshots, generated output, vendored code and binaries per [Excluded paths](scope-resolution.md#excluded-paths), and name what you excluded. If nothing survives the exclusions, treat it as no change.

## 2. With no change, ask rather than invent one

No session work and no named target means there is no change to review. Never fall back to `HEAD~1..HEAD` on your own. The last commit is whatever happened to land, often a merge or someone else's work.

Gather the facts in [Nothing to review](scope-resolution.md#nothing-to-review), state them, then offer these routes and wait:

- **The open pull request** on the current branch, first when there is one. A branch whose commits already landed resolves to no change, while its pull request is still exactly what the user meant.
- **The last commit**, `HEAD~1..HEAD`, named by short SHA and subject so the user sees what they would get.
- **A target they name**, such as `pr <n>`, a branch, a ref or a range.
- **A surface audit** of a screen, flow or app, which is not a change review. Run it as a surface review, without this file's scope block, statuses or pre-existing section.

Where exclusions emptied the scope, name the excluded files in the offer. Never report a review of nothing as `Approve`.

## 3. A diff is not a surface

A changed file is evidence, not the review subject. Its **blast radius** is the set of surfaces it renders in; review those.

Expand one hop by default, to the direct importers and callers, found with `pnpm ctx consumers <Symbol>` and `pnpm ctx impact <paths>`. Expand a second hop only for design tokens, theme values and shared primitives, where one line reaches the whole product.

Review at most five consumers in total across both hops, ordered by [the rule in Scope resolution](scope-resolution.md#expanding-to-consumers). State how many you did not expand, since an unstated cutoff reads as completeness.

## 4. Read the removed lines

Regressions are invisible in the post-change state. Read the `-` side of every hunk against [Removed signals](removed-signals.md).

A signal is a lead, not a finding. A removal is a regression only when nothing in the change replaces it, and the domain skill owns that judgement. Route each unmatched removal to its owner, report only what that skill confirms and status it `Regression`.

## 5. Classify every finding

Give every finding one status:

- `Introduced`: the change created it.
- `Regression`: the change weakened something previously correct.
- `Pre-existing`: present before the change and not made worse by it.

Status by cause, not by location. A finding a changed line causes is `Introduced` or `Regression` wherever it surfaces, including an untouched consumer of a changed token. A finding the change neither created nor worsened is `Pre-existing`, even three lines from a hunk.

To check whether a line predates the change, blame the reviewed range. A `^` prefix marks a line unchanged since the base:

```bash
git blame -L <line>,<line> "$BASE"..<head-ref> -- path/to/file
```

For uncommitted work, drop the range. A line marked `Not Committed Yet` or blamed on a commit inside `$BASE..HEAD` belongs to the change.

## 6. Hold the change to its stated intent

Read the pull request title and body, the linked issue and the commit messages, then review whether the interface delivers what they claim.

This is how you find the **incomplete** change, which a surface review misses because it inspects only the states that exist. Look for the absent ones:

- A new variant, size or theme applied to some states but not all of hover, focus, active, disabled, loading and selected.
- A new user-facing string with no key in both the `tr` and `en` bundles of `packages/i18n`, which the `hardcoded-user-text`, `translation-key-resolution` and `locale-parity` validators also catch.
- A new component with no empty, loading, error, disabled or narrow-width state.
- A control added to one surface but not to the siblings that already carry its peers, or to web but not native (AGENTS.md "Done means every platform").

Do not report scope creep. Whether a change does too much is a process question, not an interface one.

## 7. Rank and report through the review method

Rank, consolidate and cap the statused findings with [review method](review-method.md), then report in the change-scoped format of [review format](review-format.md). When `ng-review` routed its Web UI concern here, return the findings in its finding format and let it rank the whole change.

## Never mutate the working tree

A change review is read-only, including the checkout. `git fetch` writes only to `.git` and is permitted. `gh pr checkout`, `git checkout`, `git switch` and `git stash` rewrite the files the author has open, so they are never permitted (AGENTS.md "Never stash" and "Never discard shared work"). Fetch pull request refs and read them in place.

Rendered verification follows **Verify what can be verified** in the review method. For `working` and `branch` the checkout already is the head, so the maintainer's running stack renders it, together with every other agent's uncommitted edits, which the smoke stamp records. Any other target is not on the stack: mark its visual and runtime claims **Not verified**, and render it in a worktree only when the maintainer approves one (AGENTS.md "No isolated worktrees without approval").

## Before you finish

| Mistake                                                                                         | Fix                                                                                    |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Another contributor's uncommitted paths, or the whole development branch, counted as the change | Keep the session's or the named commits and paths, and name what was left out          |
| The scope block counts only uncommitted files while this session also committed                 | Review the session's commits plus its uncommitted paths, with both counts              |
| A report on `HEAD~1..HEAD` the user never chose                                                 | State the facts and offer the routes in **With no change, ask rather than invent one** |
| A changed shared component with no consumer under `Surfaces expanded`                           | Expand to its consumers and name the ones you skipped                                  |
| A deleted `aria-label`, `outline` or `prefers-reduced-motion` with no finding and no note       | Route it to its owner through [Removed signals](removed-signals.md)                    |
| A `Regression` whose removed attribute reappears elsewhere in the diff                          | Check the [equivalent replacements](removed-signals.md#equivalent-replacements) first  |
| A finding on an untouched consumer of a changed token statused `Pre-existing`                   | The change caused it, so it is `Introduced` or `Regression`                            |
| A line outside every hunk statused `Introduced` with no causing change named                    | Blame it against the reviewed range                                                    |
| `gh pr checkout` or `git switch` in the command log                                             | Fetch the ref and read files with `git show`                                           |
| A cited line that does not match `git show <head-ref>:path`                                     | Cite against the head ref named in the scope block                                     |
