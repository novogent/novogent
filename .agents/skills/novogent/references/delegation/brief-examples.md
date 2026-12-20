# Brief examples

Two complete briefs, one per common work class, each followed by why it works. Copy the shape, not the content: every field is specific to its unit. Both end with the fixed Conduct paragraph from [the template](brief-template.md), left out here.

## A sweep through an owning tool

```text
Role: worker under AGENTS.md "Orchestrate and review the diff". Do not delegate, widen
scope, ask, or commit unless this brief says so. Stop at any boundary or unresolved
question and report it with the state you left.

Outcome: every manifest under packages/ that pins a version the workspace catalog
already lists takes it as "catalog:", and `pnpm deps:check` passes.
Purpose: the catalog becomes the one owner of dependency versions, so an upgrade is a
single edit in pnpm-workspace.yaml instead of a search across packages.

Owned paths: packages/*/package.json, pnpm-lock.yaml
Read-only context: pnpm-workspace.yaml (catalog), `pnpm deps:check` output

Forbidden: git stash/reset/checkout over dirty paths; pushes; root-wide checks; a
hand-edited lockfile; a version the catalog does not list; any manifest outside
packages/.

Method: run `pnpm deps:check`, swap each reported pin for "catalog:", then
`pnpm install --lockfile-only`. When two manifests pin different versions of a package
the catalog does not list, leave both untouched.

Evidence: `pnpm deps:check` exits 0; `git diff --stat` touches only owned paths.

Report: manifests changed / manifests left out and why / the last lines of
`pnpm deps:check` / anything outside the owned paths you noticed but did not touch.
Before reporting, check each claim against a tool result from this session; report
only work you can point to evidence for and name anything unverified as unverified.
```

Why it works: the method settles the one case that would otherwise need a decision (two conflicting pins), so the worker never has to choose a version. Purpose tells the worker why a pin the catalog lacks is out of scope. The orchestrator verifies the result by scanning the diff for anything other than a `catalog:` swap and rerunning `pnpm deps:check`.

## An audit with a fixed question

```text
Role: worker under AGENTS.md "Orchestrate and review the diff". Read-only: edit no
file. Do not delegate, widen scope or ask. Stop at any boundary or unresolved question
and report it with the state you left.

Outcome: a list of every value export of packages/core/src/ that no file outside
tests imports, each with the evidence for that conclusion.
Purpose: the list feeds a removal decision the orchestrator makes, so a false "unused"
costs more than a missed candidate; when in doubt, list the export as "unsure".

Owned paths: none (read-only)
Read-only context: `pnpm ctx unit @novogent/core`, `pnpm ctx consumers <Symbol>`

Forbidden: any edit; any git command other than status, diff, log and show;
root-wide checks.

Method: for each value export, run `pnpm ctx consumers <Symbol>`. For an export with
no importer outside tests, search for its name as a string (route files, generated
files, dynamic imports) before calling it unused.

Evidence: the `ctx consumers` result and the string search for every listed export.

Report: table of export / file / verdict (unused, unsure) / evidence. Before
reporting, check each claim against a tool result from this session; report only
work you can point to evidence for and name anything unverified as unverified.
```

Why it works: the question has one defensible answer per export, and the method names the blind spot of the call graph (generated route trees and computed imports) instead of leaving the worker to trust an empty result. Purpose sets the direction of doubt, so an ambiguous export lands in "unsure" rather than "unused". The orchestrator verifies the result by rerunning `ctx consumers` on a sample and reading the "unsure" rows itself.
