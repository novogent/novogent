import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { createRecord, getRecord } from "../src/work-engine.mjs";
import { cli, clock, create, fixture, installCli } from "./helpers/work-fixture.mjs";

test("registered task and plan commands create versioned Markdown with UTC dates and random IDs", () => {
  const root = fixture();
  installCli(root);
  const ids = new Set();
  for (const [command, kind, zone] of [
    ["task:create", "task", "Pacific/Kiritimati"],
    ["plan:create", "plan", "Etc/GMT+12"],
    ["task:create", "task", "UTC"],
  ]) {
    const before = new Date().toISOString().slice(0, 10);
    const result = spawnSync("pnpm", [command, "--name", "  Add Stock Alerts  "], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, TZ: zone },
      timeout: 15000,
    });
    const after = new Date().toISOString().slice(0, 10);
    assert.equal(result.status, 0, result.stderr);
    const match =
      /^docs\/work\/(tasks|plans)\/(\d{4}-\d{2}-\d{2})-add-stock-alerts-([a-z0-9]{8})\.md$/m.exec(
        result.stdout,
      );
    assert.ok(match, result.stdout);
    assert.ok([before, after].includes(match[2]));
    const record = getRecord({ root, id: match[3] });
    assert.equal(record.kind, kind);
    assert.equal(record.title, "Add Stock Alerts");
    assert.equal(record.status, "draft");
    assert.equal(record.schemaVersion, 1);
    assert.match(record.body, /## Acceptance criteria/);
    assert.equal(record.history[0].action, "create");
    ids.add(record.id);
  }
  assert.equal(ids.size, 3);
  assert.equal(readdirSync(join(root, "docs/work/tasks")).length, 2);
  assert.equal(readdirSync(join(root, "docs/work/plans")).length, 1);
  assert.equal(existsSync(join(root, "docs/work/.create-record.lock")), false);
});

test("task and plan collisions are skipped and title is preserved independently of its slug", () => {
  const root = fixture();
  const oldTask = create(root, { generateId: () => "aaaaaaaa" });
  const oldPlan = create(root, { kind: "plan", generateId: () => "bbbbbbbb" });
  const original = readFileSync(join(root, oldTask.path), "utf8");
  const ids = [oldTask.id, oldPlan.id, "cccccccc"];
  const record = create(root, {
    name: "  Résumé / 新機能  ",
    generateId: () => ids.shift(),
  });
  assert.equal(record.path, "docs/work/tasks/2026-09-12-resume-新機能-cccccccc.md");
  assert.equal(record.title, "Résumé / 新機能");
  assert.equal(readFileSync(join(root, oldTask.path), "utf8"), original);
});

test("invalid CLI inputs fail without records or leftover locks", () => {
  const root = fixture();
  installCli(root);
  const cases = [
    [],
    ["--name", "   "],
    ["--name", "...///"],
    ["--name", "first\nsecond"],
    ["--name", "x".repeat(233)],
    ["--name", "sample", "--unknown"],
    ["--name", "one", "--name", "two"],
    ["sample"],
    ["--name", "sample", "--plan", "../wrong"],
    ["--name", "sample", "--depends-on", "aaaaaaaa", "--depends-on", "aaaaaaaa"],
  ];
  for (const args of cases) {
    const result = cli(root, ["create", "--kind", "task", ...args, "--json"], {
      cwd: join(root, "docs"),
    });
    assert.equal(result.status, 1, JSON.stringify(args));
    assert.equal(JSON.parse(result.stderr).ok, false);
    assert.equal(result.stdout, "");
    assert.deepEqual(readdirSync(join(root, "docs/work/tasks")), []);
    assert.equal(existsSync(join(root, "docs/work/.create-record.lock")), false);
  }
});

test("help through a symlink executes without creating a record", () => {
  const root = fixture();
  const alias = join(root, "task-create.mjs");
  symlinkSync(installCli(root), alias);
  const result = spawnSync(process.execPath, [alias, "--help"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /pnpm task:create --name "sample"/);
  assert.deepEqual(readdirSync(join(root, "docs/work/tasks")), []);
});

test("an existing lock is neither stolen nor removed", () => {
  const root = fixture();
  const lock = join(root, "docs/work/.create-record.lock");
  writeFileSync(lock, "another writer\n");
  assert.throws(() => create(root), { code: "WORK_LOCKED" });
  assert.equal(readFileSync(lock, "utf8"), "another writer\n");
});

test("exhausted ID retries release the lock for a later creation", () => {
  const root = fixture();
  create(root, { generateId: () => "aaaaaaaa" });
  assert.throws(() => create(root, { generateId: () => "aaaaaaaa" }), {
    code: "ID_EXHAUSTED",
  });
  assert.equal(existsSync(join(root, "docs/work/.create-record.lock")), false);
  assert.equal(create(root, { generateId: () => "bbbbbbbb" }).id, "bbbbbbbb");
});

test("a file appearing after the scan is preserved and the operation refuses the changed snapshot", () => {
  const root = fixture();
  const occupied = join(root, "docs/work/tasks/2026-09-12-race-aaaaaaaa.md");
  assert.throws(
    () =>
      createRecord({
        root,
        kind: "task",
        name: "Race",
        now: clock,
        generateId: () => {
          writeFileSync(occupied, "# Created by another writer\n");
          return "aaaaaaaa";
        },
      }),
    { code: "CONCURRENT_EDIT" },
  );
  assert.equal(readFileSync(occupied, "utf8"), "# Created by another writer\n");
  assert.deepEqual(readdirSync(join(root, "docs/work")).sort(), ["plans", "tasks"]);
});

test("redirected storage is refused", () => {
  const root = fixture();
  const outside = fixture();
  const work = join(root, "docs/work");
  rmSync(work, { recursive: true });
  symlinkSync(join(outside, "docs/work"), work, "dir");
  assert.throws(() => create(root), { code: "UNSAFE_DIRECTORY" });
  assert.deepEqual(readdirSync(join(outside, "docs/work/tasks")), []);
});

test("missing core directories fail without recreating a layout", () => {
  const root = fixture();
  rmSync(join(root, "docs/work/plans"), { recursive: true });
  assert.throws(() => create(root), { code: "ENOENT" });
  assert.equal(existsSync(join(root, "docs/work/plans")), false);
  assert.deepEqual(readdirSync(join(root, "docs/work/tasks")), []);
});
