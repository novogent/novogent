# Brief template

A brief is the whole of what the worker knows beyond the repository and the root contract. Fill every field; a missing field is a decision the worker will make alone.

```text
Role: worker under AGENTS.md "Orchestrate and review the diff". Do not delegate, widen
scope, ask, or commit unless this brief says so. Stop at any boundary or unresolved
question and report it with the state you left.

Outcome: <one observable result, e.g. "every manifest under packages/ takes
zod from the catalog and `pnpm deps:check` passes">
Purpose: <what the result enables and for whom, e.g. "the catalog becomes the one
owner of dependency versions, so an upgrade is one edit">

Owned paths: <explicit paths or globs; nothing else is edited>
Read-only context: <paths or `pnpm ctx` queries that establish the current state>

Forbidden: git stash/reset/checkout over dirty paths; pushes; root-wide checks; `pnpm smoke`;
a production Hermes home; <unit-specific prohibitions, e.g. "no lockfile edit by hand,
use pnpm install --lockfile-only">

Method: <the owning tool or the fixed question; the order of steps if it matters>

Evidence: <the one command whose output proves the outcome, plus the narrowest owner check>

Report: <shape, e.g. paths changed / paths left out and why / commands run with
their last lines / anything outside the owned paths you noticed but did not touch>.
Before reporting, check each claim against a tool result from this session; report
only work you can point to evidence for and name anything unverified as unverified.

Conduct: keep working until everything this brief asks for is done; nobody can answer
you mid-task, so finish every part that does not depend on an open question and report
the question at the end. When the work is done and checked, stop and report: add no
features, tests, files, documentation or refactors the brief did not ask for, start no
extra review rounds, and name anything worth doing outside the brief in the report
instead of doing it. Before reporting a change as done, run the Evidence command and
read its output; a command that failed to start or a syntax-only check does not count,
and a check that cannot run here is reported as not run, with the reason.
```

Purpose is the field the worker reads when the method does not cover a case: it tells the worker which reading of the outcome serves the request. The report sentence and the Conduct paragraph go into every brief unchanged. A worker's effort level depends on its model and the harness, so the paragraph covers the failures at both extremes: at the highest effort levels a worker adds unrequested work and review rounds, at lower levels it stops to check in or reports a change without a check. [Brief examples](brief-examples.md) shows two complete briefs and why each works; each ends with the same Conduct paragraph, left out there.

Keep the brief under a screen, not counting the fixed Conduct paragraph. State the boundary once, quoting the contract title, instead of restating the contract. If the outcome needs a decision the brief cannot settle, the unit is not delegable yet.
