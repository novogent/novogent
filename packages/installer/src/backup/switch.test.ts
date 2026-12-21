import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { backupFiles } from "./settings.ts";
import { recoverSwitch, switchGeneration } from "./switch.ts";

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "novogent-switch-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, "company");
  mkdirSync(home);
  const target = (live: string) => ({ live, staged: live + ".next", aside: live + ".old" });
  const database = target(join(home, "company.db"));
  const wal = { ...target(database.live + "-wal"), staged: null };
  const hermes = { ...target(join(home, "hermes")), retainRuntime: true };
  const workspace = target(join(root, "workspace"));
  writeFileSync(database.live, "old database");
  writeFileSync(database.staged, "new database");
  writeFileSync(wal.live, "old wal");
  mkdirSync(hermes.live);
  writeFileSync(join(hermes.live, "profile"), "old profile");
  const runtime = join(hermes.live, "hermes-agent");
  mkdirSync(runtime);
  const original = statSync(runtime).ino;
  mkdirSync(hermes.staged);
  writeFileSync(join(hermes.staged, "profile"), "new profile");
  mkdirSync(workspace.staged);
  writeFileSync(join(workspace.staged, "plan"), "new plan");
  const changes = [database, wal, hermes, workspace];
  const journal = join(backupFiles(home).folder, ".switch");
  const old = () => {
    assert.equal(statSync(runtime).ino, original);
    assert.equal(readFileSync(database.live, "utf8"), "old database");
    assert.equal(readFileSync(database.staged, "utf8"), "new database");
    assert.equal(readFileSync(wal.live, "utf8"), "old wal");
    assert.equal(readFileSync(join(hermes.live, "profile"), "utf8"), "old profile");
    assert.equal(readFileSync(join(hermes.staged, "profile"), "utf8"), "new profile");
    assert.equal(existsSync(workspace.live), false);
    assert.equal(readFileSync(join(workspace.staged, "plan"), "utf8"), "new plan");
    for (const { aside } of changes) assert.equal(existsSync(aside), false);
    assert.equal(existsSync(journal), false);
  };
  const current = () => {
    assert.equal(statSync(runtime).ino, original);
    assert.equal(readFileSync(database.live, "utf8"), "new database");
    assert.equal(readFileSync(database.aside, "utf8"), "old database");
    assert.equal(existsSync(wal.live), false);
    assert.equal(readFileSync(wal.aside, "utf8"), "old wal");
    assert.equal(readFileSync(join(hermes.live, "profile"), "utf8"), "new profile");
    assert.equal(readFileSync(join(hermes.aside, "profile"), "utf8"), "old profile");
    assert.equal(readFileSync(join(workspace.live, "plan"), "utf8"), "new plan");
    assert.equal(existsSync(workspace.aside), false);
    for (const { staged } of changes) if (staged) assert.equal(existsSync(staged), false);
  };
  const interrupt = (index = changes.length - 1) => {
    const module = new URL("./switch.ts", import.meta.url);
    const script = `
      import { switchGeneration } from ${JSON.stringify(module.href)};
      const [home, changes] = JSON.parse(process.argv[1]);
      switchGeneration(home, changes, index => { if (index === ${index}) process.exit(17) });
    `;
    const child = spawnSync(
      process.execPath,
      ["--import", "tsx", "--input-type=module", "--eval", script, JSON.stringify([home, changes])],
      { encoding: "utf8" },
    );
    assert.equal(child.status, 17, child.stderr);
    assert.equal(existsSync(journal), true);
  };
  return { home, database, wal, hermes, workspace, changes, journal, old, current, interrupt };
}

test("commit keeps the previous generation and startup leaves the restored one in place", (t) => {
  const { home, changes, journal, current } = fixture(t);
  const active = switchGeneration(home, changes);
  current();
  const [file] = readdirSync(journal);
  assert.ok(file);
  if (process.platform !== "win32") {
    assert.equal(statSync(journal).mode & 0o777, 0o700);
    assert.equal(statSync(join(journal, file)).mode & 0o777, 0o600);
  }
  assert.throws(() => recoverSwitch(home), /running/);
  assert.throws(() => switchGeneration(home, changes), /running/);
  active.commit();
  assert.equal(existsSync(journal), false);
  recoverSwitch(home);
  assert.throws(active.rollback);
  current();
});

test("each failed change and a failed final validation put every previous entry back", (t) => {
  const { home, changes, old } = fixture(t);
  for (const stop of changes.keys()) {
    assert.throws(
      () =>
        switchGeneration(home, changes, (index) => {
          if (stop === index) throw new Error("validation failed");
        }),
      /validation failed/,
    );
    old();
  }
  const active = switchGeneration(home, changes);
  active.rollback();
  old();
});

test("startup recovers a dead installer between changes, between renames and before commit", (t) => {
  const { home, hermes, interrupt, old, current } = fixture(t);
  interrupt(1);
  recoverSwitch(home);
  old();
  interrupt(2);
  // Interrupted rollback after parking the candidate, before replacing the old home.
  renameSync(join(hermes.live, "hermes-agent"), join(hermes.aside, "hermes-agent"));
  renameSync(hermes.live, hermes.staged);
  recoverSwitch(home);
  old();
  interrupt();
  current();
  recoverSwitch(home);
  recoverSwitch(home);
  old();
});

test("recovery refuses unknown content before moving even the last switched entry", (t) => {
  const { home, database, interrupt, current, old } = fixture(t);
  interrupt();
  writeFileSync(database.staged, "unrelated");
  assert.throws(() => recoverSwitch(home));
  assert.equal(readFileSync(database.staged, "utf8"), "unrelated");
  renameSync(database.staged, join(home, "unrelated"));
  current();
  recoverSwitch(home);
  old();
});

test("malformed journals block recovery and a new switch without touching company data", (t) => {
  const { home, journal, changes, interrupt, current } = fixture(t);
  interrupt();
  const [file] = readdirSync(journal);
  assert.ok(file);
  writeFileSync(join(journal, file), "{}");
  assert.throws(() => recoverSwitch(home));
  assert.throws(() => switchGeneration(home, changes));
  assert.equal(readFileSync(join(journal, file), "utf8"), "{}");
  current();
});

test("rejects aliases, nested paths and occupied or missing siblings before any change", (t) => {
  const { home, database, hermes, old } = fixture(t);
  const link = join(home, "alias");
  symlinkSync(hermes.live, link, process.platform === "win32" ? "junction" : "dir");
  for (const invalid of [
    database,
    { ...hermes, aside: "relative" },
    { live: join(link, "profile"), staged: null, aside: join(link, "aside") },
    { ...hermes, aside: database.live },
    { ...hermes, aside: link },
    { ...hermes, staged: join(home, "missing") },
    { ...hermes, staged: join(hermes.live, "profile") },
    { ...hermes, staged: link },
    { ...hermes, live: backupFiles(home).folder },
    { ...hermes, aside: hermes.live },
  ]) {
    assert.throws(() => switchGeneration(home, [database, invalid]));
    old();
  }
  const profile = join(hermes.live, "profile");
  assert.throws(() =>
    switchGeneration(home, [
      database,
      hermes,
      { live: profile, staged: null, aside: profile + ".old" },
    ]),
  );
  old();
  writeFileSync(hermes.aside, "earlier backup");
  assert.throws(() => switchGeneration(home, [database, hermes]));
  assert.equal(readFileSync(hermes.aside, "utf8"), "earlier backup");
  assert.equal(readFileSync(database.live, "utf8"), "old database");
});
