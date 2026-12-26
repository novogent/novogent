import { listenForBackup, serverBackup } from "./handoff.ts";
import { randomBytes, randomUUID } from "node:crypto";
import { pipeline } from "node:stream/promises";
import { HermesHub, profileDirectory } from "@novogent/hermes";
import { recoveryLedger } from "./ledger.ts";
import {
  recoveryMark,
  companionMark,
  captureCompanion,
  companionFile,
  stageHermes,
} from "./snapshot.ts";
import { restoreCompanion } from "./replacement.ts";
import assert from "node:assert/strict";
import {
  chmodSync,
  realpathSync,
  createWriteStream,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";

import { layoutOf } from "../layout.ts";
import { readBackupSettings, changeBackupSettings } from "./settings.ts";
import { KEEP_FREE_BYTES, sealArchive } from "./archive.ts";
import { PARTS, makeBackup, sidecarOf, type BackupPeer } from "./make.ts";
import { BackupError } from "./errors.ts";
import { makeRecoveryKey } from "./keys.ts";
import { openBackup, restoreOpened } from "./restore.ts";
import { lastRestore } from "./restore-record.ts";
import { restorableBackups, runRestore, startRestore } from "./restore-run.ts";
import { beyondKeep, runBackup } from "./run-backup.ts";
import { checkS3, downloadFromS3, listS3, S3Error, uploadToS3, deleteFromS3 } from "./s3.ts";
import { writeState } from "../state.ts";
import { honchoFiles } from "../steps/honcho.ts";

// A stand-in for `hermes`: its backup is the home's config.yaml, which its import puts back, so a
// restore elsewhere shows whether the old home's paths were moved to the new one. It notes each
// gateway command beside its home, so a test sees whether the gateway was stopped.
const FAKE_HERMES = `#!/bin/sh
case "$1" in
  backup) cp "$HERMES_HOME/config.yaml" "$3" ;;
  import) cp "$2" "$HERMES_HOME/config.yaml"; echo "Import complete: 1 files restored in 0.0s" ;;
  gateway) echo "$2" >> "$HERMES_HOME/../gateway-calls" ;;
  *) exit 2 ;;
esac
`;

/** An installed Novogent with its own Hermes home, a database, a secret and a working folder. */
function installation(t: TestContext, name: string, parent?: string) {
  const root = mkdtempSync(join(tmpdir(), `novogent-backup-${name}-`));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const record = { id: "ws-" + "d".repeat(32), name, port: 5841 };
  if (parent)
    writeFileSync(
      join(parent, "workspaces.json"),
      JSON.stringify({ schema: 1, primary: "main", workspaces: [record] }),
    );
  const home = parent ? join(parent, "workspaces", record.id) : join(root, "novogent");
  const hermes = join(parent ? home : root, "hermes");
  const workspace = join(parent ? home : root, "workspace");
  const layout = layoutOf(home);
  if (!parent) {
    mkdirSync(join(layout.versions, "0.0.1"), { recursive: true });
    symlinkSync(join(layout.versions, "0.0.1"), layout.current);
  }
  mkdirSync(join(home, "data"), { recursive: true });
  const bin = join(root, "hermes-bin");
  writeFileSync(bin, FAKE_HERMES);
  chmodSync(bin, 0o755);
  mkdirSync(join(hermes, "plugins"), { recursive: true });
  mkdirSync(join(hermes, "profiles", "bora", "plugins"), { recursive: true });
  symlinkSync(join(layout.current, "hermes-plugin"), join(hermes, "plugins", "novogent"));
  writeFileSync(
    join(hermes, "config.yaml"),
    `skills:\n  external_dirs: [${workspace}/skills]\nhosted_rooms:\n  profiles:\n    bora: ${hermes}/profiles/bora\n`,
  );
  writeFileSync(layout.secret, `secret-${name}`, { mode: 0o600 });
  const store = createTestDatabase();
  try {
    copyFileSync(store.url.slice("file:".length), layout.database);
  } finally {
    store.close();
  }
  const database = new DatabaseSync(layout.database);
  database.exec("create table company (name text)");
  database.prepare("insert into company values (?)").run(name);
  database.close();
  mkdirSync(join(workspace, "notes"), { recursive: true });
  writeFileSync(join(workspace, "notes", "plan.md"), `plan of ${name}`);
  const now = new Date().toISOString();
  writeState(layout, {
    schema: 1,
    version: "0.0.1",
    language: "en",
    port: parent ? record.port : 5731,
    workspace,
    hermes: {
      mode: "separate",
      bin,
      agentDir: root,
      home: hermes,
      lockDir: parent ? layout.hermesLocks : null,
      version: "0.23.6",
    },
    node: { source: "system", folder: "/usr/bin", version: "24.15.0" },
    access: { kind: "local" },
    service: "none",
    gatewayService: false,
    installedAt: now,
    updatedAt: now,
  });
  return { root, home, hermes, workspace, layout };
}

const companyIn = (file: string) => {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    return database.prepare("select name from company").get()?.name;
  } finally {
    database.close();
  }
};

test("a company restore and a replacement preserve namesakes without sharing jobs or trust", async (t) => {
  const main = installation(t, "owner");
  const other = installation(t, "second");
  const target = installation(t, "clean");
  const db = new DatabaseSync(main.layout.database);
  async function add(machine: typeof main, primary: boolean, label: string) {
    const id = randomUUID();
    const identity = randomUUID().replaceAll("-", "");
    writeFileSync(
      join(machine.root, "hermes-bin"),
      `#!/bin/sh
set -e
case "$1" in
  backup) tar -C "$HERMES_HOME" --exclude plugins -cf "$3" . ;;
  import) tar -C "$HERMES_HOME" -xf "$2" ;;
  *) exit 2 ;;
esac
`,
    );
    writeFileSync(join(machine.hermes, "install_id"), identity);
    db.prepare("INSERT INTO hermes_installation (id, identity, is_primary) VALUES (?, ?, ?)").run(
      id,
      identity,
      Number(primary),
    );
    if (!primary)
      db.prepare(
        "INSERT INTO hermes_peer (installation_id,label,address,version,credential_digest,admitted_at,last_seen_at) VALUES (?, 'Second','previous','0.23.6',hex(randomblob(32)),1,1)",
      ).run(id);
    for (const name of ["bora", "default"]) {
      const directory = await profileDirectory(realpathSync(machine.hermes), name);
      assert.ok(directory);
      const bot = "b~" + randomUUID().replaceAll("-", "");
      db.prepare(
        "INSERT INTO bot_binding(id,bot_id,installation_id,profile,proof,is_main) VALUES (?,?,?,?,?,?)",
      ).run(randomUUID(), bot, id, name, directory.proof, Number(primary && name === "default"));
      if (name === "default") continue;
      writeFileSync(join(directory.path, "config.yaml"), "model: test\n");
      for (const folder of ["cron", "sessions", "memories"]) {
        mkdirSync(join(directory.path, folder));
        writeFileSync(
          join(directory.path, folder, "same.json"),
          JSON.stringify([{ id: "same", owner: label }]),
        );
      }
    }
    return id;
  }
  const company = await add(main, true, "owner");
  const installationId = await add(other, false, "second");
  db.close();
  copyFileSync(join(main.root, "hermes-bin"), join(target.root, "hermes-bin"));
  const original = recoveryLedger(main.layout.database);
  const remote = original.find((item) => !item.primary);
  assert.ok(remote);
  const install = {
    home: other.hermes,
    bin: join(other.root, "hermes-bin"),
    agentDir: other.root,
    version: "0.23.6",
  };
  const hub = new HermesHub({ install, cwd: other.workspace });
  const connected: BackupPeer = {
    recoveryMark: () => companionMark(hub),
    capture: async (request, file, signal) => {
      await pipeline(
        captureCompanion(hub, request, signal),
        createWriteStream(file, { flags: "wx", mode: 0o600 }),
      );
    },
  };
  const peer = (id: string) => (id === installationId ? connected : undefined);
  const { key, recipient } = await makeRecoveryKey();
  const partial = await makeBackup(main.home, { recipient, now: new Date(1000) });
  assert.deepEqual(partial.manifest.missing, ["machines"]);
  await assert.rejects(openBackup(target.home, partial.file, key), BackupError);
  assert.equal(await serverBackup(main.home, null), null);
  const close = listenForBackup(main.home, peer);
  try {
    changeBackupSettings(main.home, (settings) => ({ ...settings, recipient }));
    const result = await serverBackup(main.home, null);
    assert.ok(result?.kind === "run");
    assert.deepEqual(result.last.missing, []);
    const undo = await serverBackup(main.home, recipient);
    assert.ok(undo?.kind === "undo" && undo.name.endsWith("-before-restore.age"));
  } finally {
    close();
  }
  const made = await makeBackup(main.home, { recipient, peer });
  assert.deepEqual(made.manifest.missing, []);
  assert.equal(readFileSync(sidecarOf(made.file), "utf8").includes(installationId), false);
  // A machine that sends anything but its part, or changes after it, costs only that part.
  let marks = 0;
  const hostile = (mark: () => string): BackupPeer => ({
    recoveryMark: () => Promise.resolve(mark()),
    capture: async (_request, file) => writeFileSync(file, randomBytes(512)),
  });
  const backupWith = (machine: BackupPeer, at: number) =>
    makeBackup(main.home, {
      recipient,
      now: new Date(at),
      peer: (id) => (id === installationId ? machine : undefined),
    });
  const junk = await backupWith(
    hostile(() => "same"),
    2000,
  );
  assert.deepEqual(junk.manifest.missing, []);
  const kept = await openBackup(target.home, junk.file, key);
  assert.equal(companyIn(join(kept.folder, PARTS.database)), "owner");
  rmSync(kept.folder, { recursive: true });
  await assert.rejects(openBackup(target.home, junk.file, key, installationId), BackupError);
  const changing = await backupWith(
    hostile(() => String(marks++)),
    3000,
  );
  assert.deepEqual(changing.manifest.missing, ["machines"]);

  const open = () => openBackup(target.home, made.file, key);
  const damaged = await open();
  writeFileSync(join(damaged.folder, companionFile(installationId)), "changed");
  await assert.rejects(restoreOpened(target.home, damaged), /recovery point/);
  const interrupted = await open();
  await assert.rejects(
    restoreOpened(target.home, interrupted, {
      afterMove: () => {
        throw new Error("interrupted");
      },
    }),
    /interrupted/,
  );
  assert.equal(companyIn(target.layout.database), "clean");
  assert.ok(!existsSync(join(target.hermes, "install_id")));
  await restoreOpened(target.home, await open());
  const restored = recoveryLedger(target.layout.database);
  const identities = (homes: typeof restored) =>
    homes.flatMap((home) => home.bindings.map((bot) => [home.id, bot.profile, bot.botId]));
  assert.deepEqual(identities(restored), identities(original));
  assert.deepEqual(
    restored.find((home) => !home.primary),
    remote,
  );
  const restoredDb = new DatabaseSync(target.layout.database, { readOnly: true });
  assert.equal(
    restoredDb
      .prepare("SELECT count(*) n FROM hermes_peer WHERE paused=1 AND credential_digest IS NULL")
      .get()?.n,
    1,
  );
  restoredDb.close();
  const layout = layoutOf(join(target.root, "companions", "hermes-replacement"), "companion");
  mkdirSync(layout.home, { recursive: true, mode: 0o700 });
  const workspace = join(layout.home, "workspace");
  const input = {
    layout,
    workspace,
    choice: {
      ...install,
      mode: "separate" as const,
      home: layout.hermesHome,
      lockDir: layout.hermesLocks,
    },
    file: made.file,
    key,
    company,
    installation: installationId,
  };
  await assert.rejects(restoreCompanion({ ...input, company: randomUUID() }));
  assert.ok(!existsSync(layout.hermesHome));
  const proof = await restoreCompanion(input);
  assert.equal(proof.id, installationId);
  assert.deepEqual(
    proof.bindings.map(({ previous, profile, botId, proof: next }) => {
      assert.notEqual(previous, next);
      return { profile, botId, proof: previous };
    }),
    remote.bindings,
  );
  await assert.rejects(restoreCompanion(input));
  for (const [path, owner] of [
    [target.hermes, "owner"],
    [layout.hermesHome, "second"],
    [other.hermes, "second"],
  ] as const) {
    for (const folder of ["cron", "sessions", "memories"]) {
      const dir = join(path, "profiles", "bora", folder);
      assert.deepEqual(readdirSync(dir), ["same.json"]);
      assert.deepEqual(JSON.parse(readFileSync(join(dir, "same.json"), "utf8")), [
        { id: "same", owner },
      ]);
    }
  }
  for (const [path, name] of [
    [target.workspace, "owner"],
    [workspace, "second"],
  ] as const)
    assert.equal(readFileSync(join(path, "notes", "plan.md"), "utf8"), "plan of " + name);
  assert.deepEqual(recoveryLedger(target.layout.database), restored);
});

test("a gateway heartbeat cannot hide a new message in the same WAL", async (t) => {
  const sample = installation(t, "heartbeat");
  const file = join(sample.hermes, "state.db");
  const db = new DatabaseSync(file);
  try {
    db.exec(
      "PRAGMA journal_mode=WAL;CREATE TABLE gateway_heartbeats(pid INTEGER);CREATE TABLE hosted_room_driver_leases(expires_at REAL);CREATE TABLE messages(body TEXT)",
    );
    const mark = () => recoveryMark(sample.hermes, sample.workspace);
    const before = await mark();
    db.exec("INSERT INTO gateway_heartbeats VALUES(42)");
    db.exec("INSERT INTO hosted_room_driver_leases VALUES(1.5)");
    assert.equal(await mark(), before);
    db.exec("INSERT INTO messages VALUES('message')");
    assert.notEqual(await mark(), before);
    const { recipient } = await makeRecoveryKey();
    let tries = 0;
    const working = (until: number) => (step: string) => {
      if (step === "archive" && (tries += 1) <= until)
        writeFileSync(join(sample.workspace, "changed"), String(tries));
    };
    await assert.rejects(
      makeBackup(sample.home, { recipient, step: working(Infinity) }),
      (error) => error instanceof BackupError && error.problem === "changed",
    );
    assert.equal(tries, 3);
    // A Bot that stops working meanwhile leaves the next try a moment of rest.
    tries = 0;
    const made = await makeBackup(sample.home, { recipient, step: working(1) });
    assert.equal(tries, 2);
    assert.ok(existsSync(made.file));
  } finally {
    db.close();
  }
});

test("a connected client's mark in the Hermes home is no change, and any other state file is", async (t) => {
  const sample = installation(t, "client-mark");
  const state = join(sample.hermes, "state");
  mkdirSync(state, { recursive: true });
  const mark = () => recoveryMark(sample.hermes, sample.workspace);
  const before = await mark();
  writeFileSync(join(state, "dashboard_clients.heartbeat"), "1");
  assert.equal(await mark(), before);
  writeFileSync(join(state, "other.json"), "{}");
  assert.notEqual(await mark(), before);
});

test("a database Hermes rewrites without changing a row is no change, and a new row is", async (t) => {
  const sample = installation(t, "idle-ticker");
  const cron = join(sample.hermes, "cron");
  mkdirSync(cron, { recursive: true });
  const file = join(cron, "deliveries.db");
  const db = new DatabaseSync(file);
  try {
    db.exec("CREATE TABLE deliveries(id INTEGER)");
    const mark = () => recoveryMark(sample.hermes, sample.workspace);
    const before = await mark();
    utimesSync(file, new Date(1000), new Date(1000));
    assert.equal(await mark(), before);
    db.exec("INSERT INTO deliveries VALUES(1)");
    assert.notEqual(await mark(), before);
  } finally {
    db.close();
  }
});

test("a missing or malformed manifest never leaves decrypted data behind", async (t) => {
  const company = installation(t, "invalid");
  const { key, recipient } = await makeRecoveryKey();
  const staging = join(company.root, "parts");
  mkdirSync(staging);
  writeFileSync(join(staging, "data"), "private");
  for (const [index, raw] of [null, "{", "{}"].entries()) {
    const file = join(company.root, `invalid-${index}.age`);
    const entries = ["data"];
    if (raw !== null) {
      writeFileSync(join(staging, PARTS.manifest), raw);
      entries.unshift(PARTS.manifest);
    }
    await sealArchive({ staging, entries, workspace: null, recipient, output: file });
    await assert.rejects(
      openBackup(company.home, file, key),
      (error) => error instanceof BackupError && error.problem === "notABackup",
    );
    assert.ok(existsSync(file));
    assert.deepEqual(readdirSync(join(company.home, "backups")), []);
  }
});

test("a backup opens only with its recovery key and restores on another computer's paths", async (t) => {
  const source = installation(t, "first");
  const target = installation(t, "second");
  const copies = join(source.root, "copies");
  mkdirSync(copies);
  const { key, recipient } = await makeRecoveryKey();
  changeBackupSettings(source.home, (now) => ({
    ...now,
    on: true,
    recipient,
    keep: 1,
    folder: copies,
  }));

  const older = await runBackup(source.home, { now: new Date("2026-12-09T04:00:00") });
  const { last } = await runBackup(source.home, { now: new Date("2026-12-10T04:00:00") });
  assert.equal(last.problem, null);
  assert.deepEqual(last.missing, []);
  assert.equal(last.folder, "copied");
  assert.equal(readBackupSettings(source.home).last?.name, last.name);
  // Each place keeps the newest one only, and nothing it did not write is touched.
  const backups = join(source.home, "backups");
  assert.deepEqual(
    readdirSync(backups).filter((name) => name.endsWith(".age")),
    [last.name],
  );
  assert.ok(!existsSync(join(copies, older.last.name ?? "")));
  const file = join(copies, last.name ?? "");
  assert.equal(statSync(file).mode & 0o777, 0o600);
  // Encrypted: the working folder's text is nowhere in the file.
  assert.ok(!readFileSync(file).includes("plan of first"));

  const other = await makeRecoveryKey();
  // Another key, and this key with one character mistyped, are refused as the wrong key.
  for (const wrong of [
    other.key,
    `${key.slice(0, -2)}${key.at(-2) === "Q" ? "P" : "Q"}${key.at(-1)}`,
  ])
    await assert.rejects(
      openBackup(target.home, file, wrong),
      (error) => error instanceof BackupError && error.problem === "wrongKey",
    );

  // The key file Settings saves, which the age tool reads as an identity file too.
  const opened = await openBackup(target.home, file, `# Novogent recovery key\n${key}\n`);
  assert.equal(opened.manifest.hermes.home, source.hermes);
  assert.deepEqual(opened.manifest.hermes.links, { default: ["novogent"] });
  writeFileSync(join(target.workspace, "notes", "only-here.md"), "kept aside");
  const result = await restoreOpened(target.home, opened, { now: new Date("2026-12-10T05:00:00") });

  assert.equal(result.hermesNote, null);
  assert.equal(result.memory, "absent");
  assert.equal(companyIn(target.layout.database), "first");
  assert.equal(readFileSync(target.layout.secret, "utf8"), "secret-first");
  assert.equal(readFileSync(join(target.workspace, "notes", "plan.md"), "utf8"), "plan of first");
  // The working folder that was there is moved aside, never deleted.
  assert.equal(
    readFileSync(join(result.workspaceAside ?? "", "notes", "only-here.md"), "utf8"),
    "kept aside",
  );
  const config = readFileSync(join(target.hermes, "config.yaml"), "utf8");
  assert.ok(config.includes(`${target.workspace}/skills`));
  assert.ok(config.includes(`${target.hermes}/profiles/bora`));
  assert.ok(!config.includes(source.root));
  assert.equal(
    readlinkSync(join(target.hermes, "plugins", "novogent")),
    join(target.layout.current, "hermes-plugin"),
  );
  assert.ok(!existsSync(opened.folder));
});

test("a backup the disk has no room for stops before the part that does not fit is written", async (t) => {
  const { root, home, hermes, layout } = installation(t, "full");
  const { recipient } = await makeRecoveryKey();
  writeFileSync(
    join(root, "hermes-bin"),
    FAKE_HERMES.replace("backup)", `backup) echo ran >> "$HERMES_HOME/../backup-calls";`),
  );
  mkdirSync(join(hermes, "backups"));
  writeFileSync(join(hermes, "backups", "old.zip"), Buffer.alloc(8 << 20));
  writeFileSync(join(hermes, "profiles", "bora", "long.log"), Buffer.alloc(2 << 20));
  const ran = join(root, "backup-calls");
  const noRoom = { name: "BackupError", problem: "archive" };
  const withRoom = (bytes: number) =>
    makeBackup(home, { recipient, free: () => KEEP_FREE_BYTES + bytes });

  await assert.rejects(withRoom(2 << 20), noRoom);
  assert.equal(existsSync(ran), false, "Hermes writes nothing on a disk its files do not fit");

  writeFileSync(`${layout.database}-wal`, Buffer.alloc(6 << 20));
  await assert.rejects(withRoom(4 << 20), noRoom);
  assert.equal(existsSync(ran), true, "Hermes's part fits, and the database's does not");
  rmSync(`${layout.database}-wal`);
  assert.deepEqual(
    readdirSync(join(home, "backups")).filter((name) => name.includes("stag")),
    [],
  );

  assert.ok(existsSync((await withRoom(64 << 20)).file));
});

test("a disk that fills while Hermes or Honcho writes its dump ends that dump and the backup", async (t) => {
  const { root, home, hermes } = installation(t, "filling");
  const { recipient } = await makeRecoveryKey();
  const noRoom = { name: "BackupError", problem: "archive" };
  const pid = join(root, "dump-pid");
  // Writes a part, then runs on until it is ended.
  const dump = `echo $$ > "${pid}"; echo part`;
  const filledBy = (file: () => string) => () =>
    KEEP_FREE_BYTES + (statSync(file(), { throwIfNoEntry: false })?.size ? -1 : 64 << 20);
  const ended = () => {
    assert.throws(() => process.kill(Number(readFileSync(pid, "utf8")), 0), { code: "ESRCH" });
    rmSync(pid);
  };

  const slow = join(root, "slow-hermes");
  writeFileSync(slow, `#!/bin/sh\n${dump} > "$3"\nexec sleep 30\n`);
  chmodSync(slow, 0o755);
  const zip = join(root, "hermes.zip");
  const choice = { bin: slow, home: hermes, lockDir: null };
  await assert.rejects(
    stageHermes(
      choice,
      zip,
      filledBy(() => zip),
    ),
    noRoom,
  );
  ended();
  assert.equal(existsSync(zip), false);

  const path = process.env.PATH;
  t.after(() => {
    process.env.PATH = path;
  });
  process.env.PATH = `${root}${delimiter}${path ?? ""}`;
  writeFileSync(
    join(root, "docker"),
    `#!/bin/sh\ncase "$*" in\n  *pg_dump*) ${dump}; exec sleep 30 ;;\n  *) echo api ;;\nesac\n`,
  );
  chmodSync(join(root, "docker"), 0o755);
  const { env } = honchoFiles(home);
  mkdirSync(dirname(env), { recursive: true });
  writeFileSync(env, "", { mode: 0o600 });
  const backups = join(home, "backups");
  const staged = () =>
    join(
      backups,
      readdirSync(backups).find((name) => name.startsWith(".staging-")) ?? "",
      PARTS.honchoDump,
    );
  await assert.rejects(makeBackup(home, { recipient, free: filledBy(staged) }), noRoom);
  ended();
  assert.deepEqual(
    readdirSync(backups).filter((name) => name.includes("backup") || name.includes("staging")),
    [],
  );
});

test("a backup without a recovery key is refused and recorded nowhere", async (t) => {
  const { home } = installation(t, "off");
  await assert.rejects(
    runBackup(home),
    (error) => error instanceof BackupError && error.problem === "off",
  );
  assert.equal(readBackupSettings(home).last, null);
});

test("retention keeps the newest backups and the last few taken before a restore", () => {
  const names = [
    "novogent-backup-2026-12-08-040000.age",
    "novogent-backup-2026-12-10-040000.age",
    "novogent-backup-2026-12-09-040000.age",
    "novogent-backup-2026-12-09-120000-before-restore.age",
    "novogent-backup-2026-12-11-040000-partial.age",
    "notes.txt",
  ].map((name) => ({ name, size: 10 }));
  assert.deepEqual(beyondKeep(names, { keep: 2, maxBytes: null }), [
    "novogent-backup-2026-12-08-040000.age",
  ]);
});

test("a limit on room deletes partial backups first, then the oldest, and never the newest", () => {
  const backup = (day: string, kind = "") => ({
    name: `novogent-backup-2026-12-${day}-040000${kind}.age`,
    size: 10,
  });
  const stored = [
    backup("08"),
    backup("09"),
    backup("10"),
    backup("11", "-partial"),
    backup("12", "-partial"),
  ];
  const names = (...kept: (typeof stored)[number][]) => kept.map(({ name }) => name);
  const [first, second, , partial] = stored;
  assert.ok(first && second && partial);
  assert.deepEqual(beyondKeep(stored, { keep: 7, maxBytes: 50 }), []);
  assert.deepEqual(beyondKeep(stored, { keep: 7, maxBytes: 30 }), names(partial, first));
  assert.deepEqual(beyondKeep(stored, { keep: 7, maxBytes: 1 }), names(partial, first, second));
});

/**
 * A bucket as S3 answers it, for the calls Novogent makes, refusing any unsigned call; a listing
 * returns `page` keys at a time, as S3 returns 1000.
 */
async function fakeBucket(t: TestContext, page = 1000) {
  const objects = new Map<string, Buffer>();
  const read = async (request: IncomingMessage) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks);
  };
  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://bucket");
    const [, bucket, ...key] = url.pathname.split("/");
    if (!request.headers.authorization?.startsWith("AWS4-HMAC-SHA256") || bucket !== "backups") {
      response.writeHead(403).end("<Error><Code>AccessDenied</Code></Error>");
      return;
    }
    const name = key.map(decodeURIComponent).join("/");
    if (request.method === "PUT") objects.set(name, await read(request));
    else if (request.method === "DELETE") objects.delete(name);
    else if (request.method === "GET" && name) {
      const object = objects.get(name);
      const range = /^bytes=(\d+)-(\d+)$/.exec(request.headers.range ?? "");
      if (!object) response.writeHead(404).end("<Error><Code>NoSuchKey</Code></Error>");
      else if (!range) response.end(object);
      else {
        const part = object.subarray(Number(range[1]), Number(range[2]) + 1);
        const upTo = Number(range[1]) + part.byteLength - 1;
        response
          .writeHead(206, { "content-range": `bytes ${range[1]}-${upTo}/${object.byteLength}` })
          .end(part);
      }
      return;
    } else if (request.method === "GET") {
      const prefix = url.searchParams.get("prefix") ?? "";
      const keys = [...objects.keys()].filter((object) => object.startsWith(prefix)).toSorted();
      const from = Number(url.searchParams.get("continuation-token") ?? 0);
      const more = from + page < keys.length;
      const contents = keys
        .slice(from, from + page)
        .map(
          (k) => `<Contents><Key>${k}</Key><Size>${objects.get(k)?.byteLength}</Size></Contents>`,
        )
        .join("");
      const rest = more
        ? `<IsTruncated>true</IsTruncated><NextContinuationToken>${from + page}</NextContinuationToken>`
        : "<IsTruncated>false</IsTruncated>";
      response.end(`<ListBucketResult>${contents}${rest}</ListBucketResult>`);
      return;
    }
    response.end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;
  return { objects, endpoint: `http://127.0.0.1:${port}` };
}

test("a backup goes to S3 storage under its prefix, and refused keys say why", async (t) => {
  const bucket = await fakeBucket(t, 2);
  const target = {
    endpoint: bucket.endpoint,
    region: "auto",
    bucket: "backups",
    prefix: "novogent/",
    accessKeyId: "test-access",
    secretAccessKey: "test-secret",
  };
  await checkS3(target);
  assert.equal(bucket.objects.size, 0);
  const folder = mkdtempSync(join(tmpdir(), "novogent-s3-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, "novogent-backup-2026-12-10-040000.age");
  writeFileSync(file, "sealed");
  await uploadToS3(target, file, "novogent-backup-2026-12-10-040000.age");
  assert.equal(
    bucket.objects.get("novogent/novogent-backup-2026-12-10-040000.age")?.toString(),
    "sealed",
  );
  assert.deepEqual(await listS3(target), [
    { name: "novogent-backup-2026-12-10-040000.age", size: 6 },
  ]);
  // A listing longer than one page is read to its end.
  for (const hour of ["05", "06", "07", "08"])
    bucket.objects.set(`novogent/novogent-backup-2026-12-10-${hour}0000.age`, Buffer.from(hour));
  assert.equal((await listS3(target)).length, 5);
  for (const { name } of await listS3(target)) await deleteFromS3(target, name);
  assert.equal(bucket.objects.size, 0);

  const endless = createServer((request, response) => {
    if (request.headers.range)
      response.writeHead(206, { "content-range": "bytes 0-0/9000000000000" }).end("x");
    else
      response.end(
        "<IsTruncated>true</IsTruncated><NextContinuationToken>1</NextContinuationToken>",
      );
  });
  await new Promise<void>((resolve) => endless.listen(0, "127.0.0.1", resolve));
  t.after(() => endless.close());
  const { port } = endless.address() as AddressInfo;
  await assert.rejects(
    listS3({ ...target, endpoint: `http://127.0.0.1:${port}` }),
    (error) => error instanceof S3Error && error.code === "ListingWithoutEnd",
  );
  await assert.rejects(
    downloadFromS3({ ...target, endpoint: `http://127.0.0.1:${port}` }, "a", join(folder, "a")),
    (error) => error instanceof S3Error && error.code === "WrongPart",
  );

  await assert.rejects(
    checkS3({ ...target, bucket: "someone-else" }),
    (error) => error instanceof S3Error && error.status === 403 && error.code === "AccessDenied",
  );
});

function addUnboundBot(file: string) {
  const db = new DatabaseSync(file);
  try {
    db.exec("insert into org_member (id) values ('bot:ada')");
  } finally {
    db.close();
  }
}

test("unbound Bot records prevent sealing a backup and applying a changed snapshot", async (t) => {
  const company = installation(t, "active");
  const { key, recipient } = await makeRecoveryKey();
  changeBackupSettings(company.home, (now) => ({ ...now, on: true, recipient }));
  const backups = join(company.home, "backups");
  const { last } = await runBackup(company.home);
  const source = join(backups, last.name ?? "");
  const archive = readFileSync(source);
  const opened = await openBackup(company.home, source, key);
  addUnboundBot(join(opened.folder, PARTS.database));
  const steps: string[] = [];
  const before = readFileSync(company.layout.database);
  await assert.rejects(
    restoreOpened(company.home, opened, { step: (step) => steps.push(step) }),
    /unbound Bot references/,
  );
  assert.equal(steps.length, 0);
  assert.ok(!existsSync(opened.folder));
  assert.deepEqual(readFileSync(company.layout.database), before);

  addUnboundBot(company.layout.database);
  const entries = readdirSync(backups);
  await assert.rejects(
    runBackup(company.home, { step: (step) => steps.push(step) }),
    (error) => error instanceof BackupError && error.problem === "database",
  );
  assert.deepEqual(steps, ["database"], "inconsistent ownership stops even the first home backup");
  assert.deepEqual(readdirSync(backups), entries);
  assert.deepEqual(readFileSync(source), archive);
});

test("an incompatible archive is refused before creating an undo or stopping a service", async (t) => {
  const company = installation(t, "active");
  const { key, recipient } = await makeRecoveryKey();
  changeBackupSettings(company.home, (now) => ({ ...now, on: true, recipient }));
  const { last } = await runBackup(company.home);
  const name = last.name ?? "";
  const backups = join(company.home, "backups");
  const output = join(backups, name);
  const { folder, manifest } = await openBackup(company.home, output, key);
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  assert.equal(manifest.format, 3);

  for (const kind of ["earlier", "unbound", "missing", "incomplete"] as const) {
    const file = join(folder, PARTS.database);
    copyFileSync(company.layout.database, file);
    writeFileSync(
      join(folder, PARTS.manifest),
      JSON.stringify(kind === "earlier" ? { ...manifest, format: 1 } : manifest),
    );
    if (kind === "unbound") {
      addUnboundBot(file);
    } else if (kind === "missing" || kind === "incomplete") {
      const snapshot = new DatabaseSync(file);
      try {
        snapshot.exec(
          kind === "missing"
            ? "drop table bot_binding"
            : "alter table bot_binding rename column proof to old_proof",
        );
      } finally {
        snapshot.close();
      }
    }
    await sealArchive({
      staging: folder,
      entries: [PARTS.manifest, PARTS.novogent, PARTS.hermes],
      workspace: null,
      recipient,
      output,
    });
    const archive = readFileSync(output);
    const stages: string[] = [];
    const result = await runRestore(company.home, { place: "here", name }, key, {
      stage: (stage) => stages.push(stage),
    });
    assert.deepEqual(
      result?.outcome === "failed" && [result.problem, result.changed, result.undo],
      ["notABackup", false, null],
    );
    assert.deepEqual(stages, ["opening"]);
    assert.equal(companyIn(company.layout.database), "active");
    assert.ok(!existsSync(join(company.root, "gateway-calls")));
    assert.deepEqual(readFileSync(output), archive);
    assert.deepEqual(
      readdirSync(backups)
        .filter((entry) => entry.startsWith(".restore-"))
        .map((entry) => join(backups, entry)),
      [folder],
    );
  }
});

test("restoring a sibling workspace leaves the installation's first database, files and keys intact", async (t) => {
  const first = installation(t, "main");
  const second = installation(t, "studio", first.home);
  assert.equal(first.layout.current, second.layout.current);
  const original = readFileSync(first.layout.secret, "utf8");
  const { key, recipient } = await makeRecoveryKey();
  changeBackupSettings(second.home, (now) => ({ ...now, on: true, recipient }));
  const { last } = await runBackup(second.home);
  assert.ok(last.name);
  const db = new DatabaseSync(second.layout.database);
  db.exec("update company set name = 'later'");
  db.close();
  writeFileSync(join(second.workspace, "notes", "plan.md"), "later");
  const result = await runRestore(second.home, { place: "here", name: last.name }, key);
  assert.equal(result?.outcome, "done");
  assert.equal(companyIn(first.layout.database), "main");
  assert.equal(companyIn(second.layout.database), "studio");
  assert.equal(readFileSync(join(first.workspace, "notes", "plan.md"), "utf8"), "plan of main");
  assert.equal(readFileSync(join(second.workspace, "notes", "plan.md"), "utf8"), "plan of studio");
  assert.ok(readFileSync(first.layout.secret, "utf8") === original);
  assert.equal(lastRestore(first.home), null);
});

test("a restore with the wrong key ends before anything stops, and the right key leaves the backup that undoes it", async (t) => {
  const company = installation(t, "first");
  const { key, recipient } = await makeRecoveryKey();
  changeBackupSettings(company.home, (now) => ({ ...now, on: true, recipient }));
  const { last } = await runBackup(company.home, { now: new Date("2026-12-10T04:00:00") });
  const name = last.name ?? "";
  const database = new DatabaseSync(company.layout.database);
  database.exec("update company set name = 'later'");
  database.close();
  const backups = join(company.home, "backups");
  const gatewayCalls = join(company.root, "gateway-calls");

  const stages: string[] = [];
  const refused = await runRestore(
    company.home,
    { place: "here", name },
    (await makeRecoveryKey()).key,
    { stage: (stage) => stages.push(stage) },
  );
  assert.deepEqual(
    refused?.outcome === "failed" && [refused.problem, refused.changed, refused.undo],
    ["wrongKey", false, null],
  );
  assert.deepEqual(stages, ["opening"]);
  assert.ok(!existsSync(gatewayCalls));
  assert.equal(companyIn(company.layout.database), "later");
  assert.ok(!readdirSync(backups).some((file) => file.endsWith("-before-restore.age")));

  const done = await runRestore(company.home, { place: "here", name }, key);
  assert.ok(done?.outcome === "done");
  assert.equal(readFileSync(gatewayCalls, "utf8"), "stop\n");
  assert.equal(companyIn(company.layout.database), "first");
  // Nothing starts this installation's server, which the end says.
  assert.equal(done.server, "startYourself");
  assert.deepEqual(lastRestore(company.home), done);
  // The installation as it was is a backup of its own, listed for a restore that undoes this one.
  assert.ok(done.undo.endsWith("-before-restore.age"));
  assert.ok(existsSync(join(backups, done.undo)));
  const { backups: listed } = await restorableBackups(company.home);
  assert.deepEqual(listed.find((backup) => backup.name === done.undo)?.beforeRestore, true);
  // The restore's record is the owner's alone and holds no key.
  const record = join(backups, ".restore.json");
  assert.equal(statSync(record).mode & 0o777, 0o600);
  assert.ok(!readFileSync(record, "utf8").includes(key));
});

test("a restore the app asks for gets its recovery key on its input alone, and one that ends without a word is lost", async (t) => {
  const company = installation(t, "first");
  const { key } = await makeRecoveryKey();
  const request = {
    source: { place: "here" as const, name: "novogent-backup-2026-12-10-040000.age" },
    key,
  };
  // A stand-in for the `novogent` command, which notes what it was started with and ends.
  mkdirSync(join(company.layout.current, "bin"));
  writeFileSync(
    join(company.layout.current, "bin", "novogent.mjs"),
    `import { writeFileSync } from "node:fs";
import { join } from "node:path";
let asked = "";
for await (const chunk of process.stdin.setEncoding("utf8")) asked += chunk;
const told = [...process.argv, ...Object.values(process.env)].join("\\n");
writeFileSync(
  join(process.argv.at(-1), "asked.json"),
  JSON.stringify({ argv: process.argv.slice(2), asked: JSON.parse(asked), told: told.includes(JSON.parse(asked).key) }),
);
`,
  );

  assert.equal(startRestore(company.home, request), true);
  const record = join(company.home, "backups", ".restore.json");
  assert.ok(!readFileSync(record, "utf8").includes(key));
  const noted = join(company.home, "asked.json");
  for (let tries = 0; tries < 200 && !existsSync(noted); tries += 1)
    await new Promise((resolve) => setTimeout(resolve, 50));
  assert.deepEqual(JSON.parse(readFileSync(noted, "utf8")), {
    argv: ["restore", "--stdin", "--home", company.home],
    asked: request,
    told: false,
  });
  let end = lastRestore(company.home);
  for (let tries = 0; tries < 200 && !end; tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    end = lastRestore(company.home);
  }
  assert.deepEqual(end?.outcome === "failed" && [end.problem, end.changed], ["lost", false]);
});

test("a backup only in S3 storage is listed for a restore and downloaded whole", async (t) => {
  const bucket = await fakeBucket(t);
  const company = installation(t, "first");
  const s3 = {
    endpoint: bucket.endpoint,
    region: "auto",
    bucket: "backups",
    prefix: "novogent/",
    accessKeyId: "test-access",
    secretAccessKey: "test-secret",
  };
  const name = "novogent-backup-2026-12-10-040000.age";
  bucket.objects.set(`novogent/${name}`, Buffer.from("sealed bytes"));
  changeBackupSettings(company.home, (now) => ({ ...now, s3 }));

  const found = await restorableBackups(company.home);
  assert.deepEqual(
    found.backups.map((backup) => [backup.place, backup.name]),
    [["s3", name]],
  );
  assert.deepEqual(found.unread, []);
  const file = join(company.root, "fetched.age");
  await downloadFromS3(s3, name, file);
  assert.equal(readFileSync(file, "utf8"), "sealed bytes");
  assert.equal(statSync(file).mode & 0o777, 0o600);

  // A storage that refuses is named, and the backups the server keeps are still listed.
  changeBackupSettings(company.home, (now) => ({ ...now, s3: { ...s3, bucket: "someone-else" } }));
  assert.deepEqual(await restorableBackups(company.home), { backups: [], unread: ["s3"] });
});
