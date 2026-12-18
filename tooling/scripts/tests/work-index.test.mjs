import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkIndex } from "../src/work-index.mjs";
import { readStore } from "../src/work-store.mjs";
import { cli, create, fixture, installCli } from "./helpers/work-fixture.mjs";

const init = (root) => execFileSync("git", ["init", "--quiet"], { cwd: root });
const stage = (root, path) => execFileSync("git", ["add", "--", path], { cwd: root });

test("the staged check rejects staged corruption even when the working copy is valid", () => {
  const root = fixture();
  installCli(root);
  init(root);
  const task = create(root);
  const path = join(root, task.path);
  const original = readFileSync(path, "utf8");
  writeFileSync(path, "# Invalid staged record\n");
  stage(root, task.path);
  writeFileSync(path, original);
  assert.equal(readStore(root).length, 1);
  assert.throws(() => checkIndex(root), { code: "INVALID_METADATA" });
  const result = cli(root, ["check", "--staged", "--json"]);
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stderr).error.code, "INVALID_METADATA");
});

test("the staged check reads committed-intent blobs rather than unrelated unstaged edits", () => {
  const root = fixture();
  init(root);
  const task = create(root);
  stage(root, task.path);
  writeFileSync(join(root, task.path), "# Unfinished unstaged edit\n");
  assert.throws(() => readStore(root), { code: "INVALID_METADATA" });
  assert.deepEqual(checkIndex(root), {
    valid: true,
    records: 1,
    scope: "index",
  });
});

test("a dependency in the working tree cannot satisfy a missing staged dependency", () => {
  const root = fixture();
  init(root);
  const prerequisite = create(root, { name: "Prerequisite" });
  const consumer = create(root, {
    name: "Consumer",
    dependsOn: [prerequisite.id],
  });
  stage(root, consumer.path);
  assert.throws(() => checkIndex(root), { code: "MISSING_REFERENCE" });
  stage(root, prerequisite.path);
  assert.deepEqual(checkIndex(root), {
    valid: true,
    records: 2,
    scope: "index",
  });
  execFileSync("git", ["update-index", "--force-remove", "--", prerequisite.path], { cwd: root });
  assert.throws(() => checkIndex(root), { code: "MISSING_REFERENCE" });
});
