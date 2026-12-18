import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { create, fixture, installCli, packageJson, repository } from "./helpers/work-fixture.mjs";

test("the local gate runs the work check and pre-commit keeps only the staged work check", () => {
  const gate = join(repository, "tooling/scripts/src/ci.mjs");
  if (existsSync(gate)) assert.match(readFileSync(gate, "utf8"), /work:check/);
  const hookPath = join(repository, ".husky/pre-commit");
  if (existsSync(hookPath)) {
    const hook = readFileSync(hookPath, "utf8");
    assert.match(hook, /^pnpm work:check --staged$/m);
    assert.doesNotMatch(hook, /^pnpm --filter @novogent\/scripts test$/m);
  }
  assert.equal(packageJson.scripts["work:check"], "node tooling/scripts/src/work-cli.mjs check");
  const root = fixture();
  installCli(root);
  const task = create(root);
  writeFileSync(join(root, task.path), "# Incomplete legacy record\n");
  const failed = spawnSync("pnpm", ["work:check"], {
    cwd: root,
    encoding: "utf8",
    timeout: 15000,
  });
  assert.equal(failed.status, 1, failed.stdout);
  assert.match(failed.stderr, /INVALID_METADATA/);
});
