# The shared index

Several agents work in one checkout and share one Git index. These are the cases where the ordinary `git add` and `git commit` of the [commit](../commit.md) procedure would take more than your unit.

## Unrelated paths are already staged

A bare `git commit` includes them. When the whole working-tree content of each owned file is intended, isolate the commit by path:

1. Review `git diff HEAD -- <owned-paths>`.
2. Run `git commit --dry-run --only -- <owned-paths>`.
3. Commit with the same exact path set and the message.
4. Check the resulting commit and that the unrelated index entries are still there.

`--only` takes the named files' working-tree content, so it does not fit a file that also holds someone else's hunks. It neither bypasses hooks nor authorizes new content.

## One file holds work of several contributors

Stage your hunks with `git add -p -- <path>`. When they cannot be separated, leave the file out and report it.

## You staged too much

`git restore --staged -- <path>` changes the index without touching the working tree. Use it for paths this task staged by mistake. Do not unstage another agent's work as cleanup.

## A generated artifact is mixed

The route tree, the environment modules, the better-auth schema, Drizzle migrations and the lockfile come from their owning tools and must agree with the combined inputs (AGENTS.md "Generate through the owning tool"). Review the full generated diff. Do not edit or partially stage a generated file into a state that omits a declaration another change needs; commit the inputs and the artifact as one coherent unit.
