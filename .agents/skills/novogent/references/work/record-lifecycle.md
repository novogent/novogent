# Operate authorized work records

Read the current [work contract](../../../../../docs/work/README.md) before mutation. It owns fields, transitions, graph constraints, storage, and recovery. The [root manifest](../../../../../package.json) routes commands to [work-cli.mjs](../../../../../tooling/scripts/src/work-cli.mjs), which calls the shared [work engine](../../../../../tooling/scripts/src/work-engine.mjs).

1. Inspect with `pnpm work list`, `pnpm work next`, or `pnpm work show --id ID --json`. Replace `ID`, `HASH`, and `ACTOR` below with the real record ID, latest `data.hash`, and actual session identity. Inspection does not claim work.
2. Create only the requested record through `pnpm task:create --name "Title" --actor ACTOR` or `pnpm plan:create --name "Title" --actor ACTOR`. Use documented create options for parent plans and dependencies. Inspect existing records before retrying lost creation output.
3. Prepare the complete Markdown body without frontmatter and submit it with `pnpm work edit --id ID --actor ACTOR --expect HASH --body-file /path/to/body.md`. Verify the returned state and use its new hash for the next operation.
4. Advance a complete brief with `pnpm work transition --id ID --actor ACTOR --expect HASH --to ready`. Claim through the same command with `--to in_progress`. The engine checks dependencies and parent-plan state. A cancelled prerequisite does not satisfy a dependency.
5. On resume, inspect current owner, hash, Notes, dependencies, and parent state. Continue an existing valid claim as its owner. Do not issue a same-state transition or assume ownership expired.
6. Before closure, save actual Evidence and checked acceptance through the body edit. Use `--to done` only when required proof exists. Preserve the plan's own acceptance and integration proof when all member tasks become terminal.
7. Before release, save resumption context in Notes, then use `--to ready --reason "Handoff reason"`. Blocking uses `--to blocked --reason "Blocker"`. Follow the contract's allowed path for replanning or reopening instead of editing frozen scope or terminal evidence directly.
8. Validate authorized record changes with `pnpm work:check`. For staged records, its `--staged` option checks the full index snapshot. Record that structural validity cannot certify evidence quality.

On `STALE_RECORD`, reread and reconcile. On `OWNER_CONFLICT`, coordinate with the owner. On `WORK_LOCKED`, inspect `pnpm work lock` and follow the documented abandoned-writer recovery before any cleanup. On `PUBLICATION_UNCERTAIN`, inspect the destination and history before replaying a write.

The [lifecycle tests](../../../../../tooling/scripts/tests/work-lifecycle.test.mjs) exercise ownership and proof gates using temporary records. The [wiring test](../../../../../tooling/scripts/tests/work-wiring.test.mjs) invokes the actual package command in a temporary repository. Inspect those fixtures if tooling itself changes. Never use real work records as test data.
