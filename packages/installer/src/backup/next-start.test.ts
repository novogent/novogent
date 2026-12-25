import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";

import { layoutOf } from "../layout.ts";
import { BackupError } from "./errors.ts";
import { makeRecoveryKey } from "./keys.ts";
import { canBackUp, makeBackup } from "./make.ts";
import { recoverInstalledRestore } from "./next-start.ts";
import { openBackup, recoverInterrupted } from "./restore.ts";
import { lastRestore, readWaitingRestore, runningRestore } from "./restore-record.ts";
import { restoreWay, runRestore } from "./restore-run.ts";
import { holdRunning, markAlive, processMark } from "./running.ts";
import { backupFiles } from "./settings.ts";

// A Novogent as its image runs it: no installer's record, everything in one volume that is the
// Hermes home itself, and only the environment to say where things are. The stand-in for `hermes`
// backs up the home's config.yaml and notes each gateway command beside the volume.
const FAKE_HERMES = `#!/bin/sh
case "$1" in
  --version) echo "Hermes Agent v1.1.0" ;;
  backup) cp "$HERMES_HOME/config.yaml" "$3" ;;
  import) cp "$2" "$HERMES_HOME/config.yaml"; echo "Import complete: 1 files restored in 0.0s" ;;
  gateway) echo "$2" >> "$HERMES_HOME/../gateway-calls" ;;
  *) exit 2 ;;
esac
`;

function container(t: TestContext, name: string) {
  const root = mkdtempSync(join(tmpdir(), `novogent-volume-${name}-`));
  const volume = join(root, "data");
  const home = join(volume, ".novogent");
  const workspace = join(volume, "workspace");
  const layout = layoutOf(home);
  mkdirSync(join(home, "data"), { recursive: true });
  mkdirSync(join(volume, "plugins"));
  mkdirSync(workspace);
  const bin = join(root, "hermes-bin");
  writeFileSync(bin, FAKE_HERMES);
  chmodSync(bin, 0o755);
  symlinkSync(join(root, "package", "hermes-plugin"), join(volume, "plugins", "novogent"));
  writeFileSync(join(volume, "config.yaml"), `company: ${name}\n`);
  writeFileSync(join(workspace, "plan.md"), `plan of ${name}`);
  writeFileSync(join(home, "server.lock"), "held");
  writeFileSync(layout.secret, `secret-${name}`, { mode: 0o600 });
  const store = createTestDatabase();
  try {
    copyFileSync(store.url.slice("file:".length), layout.database);
  } finally {
    store.close();
  }
  query(layout.database, "create table company (name text)");
  query(layout.database, `insert into company values ('${name}')`);
  const env = {
    NOVOGENT_HOME: home,
    NOVOGENT_WORKSPACE: workspace,
    HERMES_HOME: volume,
    HERMES_BIN: bin,
  };
  const before = Object.keys(env).map((key) => [key, process.env[key]] as const);
  Object.assign(process.env, env);
  t.after(() => {
    for (const [key, value] of before)
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    rmSync(root, { recursive: true, force: true });
  });
  return { root, volume, home, workspace, layout };
}

function query(file: string, sql: string) {
  const database = new DatabaseSync(file);
  try {
    database.exec(sql);
  } finally {
    database.close();
  }
}

/** Which company every part of the volume belongs to. */
function partsOf({ volume, workspace, layout }: ReturnType<typeof container>) {
  const database = new DatabaseSync(layout.database, { readOnly: true });
  try {
    return {
      database: database.prepare("select name from company").get()?.name,
      hermes: readFileSync(join(volume, "config.yaml"), "utf8").trim(),
      workspace: readFileSync(join(workspace, "plan.md"), "utf8"),
      secret: readFileSync(layout.secret, "utf8"),
    };
  } finally {
    database.close();
  }
}

const whole = (name: string) => ({
  database: name,
  hermes: `company: ${name}`,
  workspace: `plan of ${name}`,
  secret: `secret-${name}`,
});

/** A backup of `first`, whose volume then became `later` in every part, and its restore asked. */
async function asked(t: TestContext) {
  const company = container(t, "first");
  const { key, recipient } = await makeRecoveryKey();
  const made = await makeBackup(company.home, { recipient });
  assert.deepEqual(made.manifest.missing, []);
  query(company.layout.database, "update company set name = 'later'");
  writeFileSync(join(company.volume, "config.yaml"), "company: later\n");
  writeFileSync(join(company.volume, "only-later.txt"), "kept aside");
  writeFileSync(join(company.workspace, "plan.md"), "plan of later");
  writeFileSync(company.layout.secret, "secret-later", { mode: 0o600 });
  assert.equal(restoreWay(company.home), "restart");
  const end = await runRestore(company.home, { place: "here", name: made.name }, key);
  assert.equal(end, null, "the next start carries it out");
  assert.deepEqual(partsOf(company), whole("later"), "nothing changed yet");
  assert.ok(runningRestore(company.home));
  assert.equal(lastRestore(company.home), null);
  const waiting = readFileSync(backupFiles(company.home).waiting, "utf8");
  assert.ok(!waiting.includes(key));
  return { ...company, made };
}

test("a container's restore waits for the next start, which puts every part in place", async (t) => {
  const company = await asked(t);
  const lock = statSync(join(company.home, "server.lock")).ino;
  const volume = statSync(company.volume).ino;

  await recoverInstalledRestore(company.home);

  assert.deepEqual(partsOf(company), whole("first"));
  assert.ok(!existsSync(join(company.volume, "only-later.txt")));
  assert.equal(statSync(join(company.home, "server.lock")).ino, lock, "the held lock stays");
  assert.equal(statSync(company.volume).ino, volume, "the volume's own folder stays");
  assert.ok(existsSync(join(backupFiles(company.home).folder, company.made.name)));
  const end = lastRestore(company.home);
  assert.ok(end?.outcome === "done");
  assert.ok(existsSync(join(backupFiles(company.home).folder, end.undo)));
  assert.equal(readFileSync(join(company.root, "gateway-calls"), "utf8"), "stop\nstart\n");

  // Another start finds nothing to do.
  await recoverInstalledRestore(company.home);
  assert.deepEqual(partsOf(company), whole("first"));
  assert.equal(runningRestore(company.home), null);
});

test("a container killed while the parts change goes back to the old ones, and the next start restores", async (t) => {
  const company = await asked(t);
  const { folder } = readWaitingRestore(company.home);
  const module = (name: string) => JSON.stringify(new URL(name, import.meta.url).href);
  const script = `
    import { readFileSync } from "node:fs";
    import { join } from "node:path";
    import { restoreOpened } from ${module("./restore.ts")};
    import { backupFiles } from ${module("./settings.ts")};
    const [home, name] = JSON.parse(process.argv[1]);
    const files = backupFiles(home);
    const folder = join(files.folder, name);
    const manifest = JSON.parse(readFileSync(join(folder, "manifest.json"), "utf8"));
    await restoreOpened(home, { folder, manifest, machine: null }, {
      waiting: files.waiting,
      afterMove: (index) => { if (index === 1) process.exit(17) },
    });
  `;
  const child = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "--input-type=module",
      "--eval",
      script,
      JSON.stringify([company.home, folder]),
    ],
    { encoding: "utf8" },
  );
  assert.equal(child.status, 17, child.stderr);

  await recoverInterrupted(company.home);
  assert.deepEqual(partsOf(company), whole("later"), "all of the old data is back");

  await recoverInstalledRestore(company.home);
  assert.deepEqual(partsOf(company), whole("first"));
});

test("a restore the next start cannot carry out leaves the data as it was and says so", async (t) => {
  const company = await asked(t);
  const files = backupFiles(company.home);
  rmSync(join(files.folder, readWaitingRestore(company.home).folder, "novogent", "secret"));

  await recoverInstalledRestore(company.home);

  assert.deepEqual(partsOf(company), whole("later"));
  assert.ok(!existsSync(files.waiting), "it is not tried at every start");
  const end = lastRestore(company.home);
  assert.ok(end?.outcome === "failed");
  assert.deepEqual([end.problem, end.changed], ["failed", false]);
  assert.ok(end.undo);
});

test("a server whose environment names another folder keeps no backups there", (t) => {
  const company = container(t, "first");
  assert.equal(canBackUp(company.home), true);
  assert.equal(canBackUp(join(company.root, "elsewhere")), false);
});

test("memory on a service Novogent does not run is named as missing, and the backup still restores", async (t) => {
  const company = container(t, "first");
  const { key, recipient } = await makeRecoveryKey();
  query(
    company.layout.database,
    "insert into memory_service (id, enabled, url, recall_tokens) values ('memory', 1, 'http://honcho:8000', 800)",
  );
  const made = await makeBackup(company.home, { recipient });
  assert.deepEqual(made.manifest.missing, ["memoryElsewhere"]);
  assert.ok(!made.name.includes("-partial"));
  const opened = await openBackup(company.home, made.file, key);
  rmSync(opened.folder, { recursive: true });
});

test("a backup with migrations this version does not ship is refused before anything changes", async (t) => {
  const company = container(t, "first");
  const { key, recipient } = await makeRecoveryKey();
  query(
    company.layout.database,
    `create table if not exists __drizzle_migrations
       (id integer primary key, hash text not null, created_at numeric, name text, applied_at text)`,
  );
  query(
    company.layout.database,
    "insert into __drizzle_migrations (hash, name) values ('x', '29990101000000_later')",
  );
  const made = await makeBackup(company.home, { recipient });
  mkdirSync(join(company.layout.current, "migrations"), { recursive: true });
  await assert.rejects(
    openBackup(company.home, made.file, key),
    (error) => error instanceof BackupError && error.problem === "otherVersion",
  );
  assert.deepEqual(partsOf(company), whole("first"));
});

test("a mark holds while its process runs, and not for a later process with the same id", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "novogent-mark-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, "mark");
  assert.equal(markAlive(processMark()), true);
  assert.equal(markAlive(`${process.pid}.1`), false);
  writeFileSync(file, `${process.pid}.1`);
  const release = holdRunning(file);
  assert.throws(() => holdRunning(file), BackupError);
  release();
});
