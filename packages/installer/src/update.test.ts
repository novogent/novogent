import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { layoutOf, type Layout } from "./layout.ts";
import { repair } from "./repair.ts";
import { readInstallation, writeState, type InstallState } from "./state.ts";
import { createTranslate } from "./strings.ts";
import type { Ui } from "./ui.ts";
import { pendingUpdate, update } from "./update.ts";

async function recordingUi() {
  const said: string[] = [];
  const say = (text: string) => void said.push(text);
  const ui: Ui = {
    attended: false,
    t: await createTranslate("en", "terminal"),
    intro: say,
    outro: say,
    step: say,
    info: say,
    ok: say,
    warn: say,
    fail: say,
    note: say,
    address: say,
    select: () => Promise.reject(new Error("no question expected")),
    confirm: () => Promise.reject(new Error("no question expected")),
    text: () => Promise.reject(new Error("no question expected")),
    secret: () => Promise.reject(new Error("no question expected")),
    task: async (_text, work, done) => {
      const result = await work();
      if (done) say(done(result));
      return result;
    },
    attach: () => Promise.resolve(0),
  };
  return { ui, said };
}

/** A `novogent` package of `version` built at `builtAt`, with a migration trial that prints `trial`. */
function writePackage(root: string, version: string, builtAt: string, trial?: string): void {
  mkdirSync(join(root, "server"), { recursive: true });
  mkdirSync(join(root, "migrations"), { recursive: true });
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({ name: "novogent", version, novogent: { commit: null, builtAt } }),
  );
  if (trial) writeFileSync(join(root, "server", "check-migrations.mjs"), trial);
}

const folderOf = (version: string, builtAt: string) =>
  `${version}-${builtAt.replace(/\D/g, "").slice(0, 14)}`;

/**
 * An installation running 0.0.1 without a service, with a database holding one row, and 0.0.2
 * already installed beside it (as `npm install` would leave it), whose trial prints `trial`.
 */
function installation(t: TestContext, trial: string) {
  const home = mkdtempSync(join(tmpdir(), "novogent-update-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const layout = layoutOf(home);
  const old = { version: "0.0.1", builtAt: "2026-12-01T00:00:00.000Z" };
  const next = { version: "0.0.2", builtAt: "2026-12-10T00:00:00.000Z" };
  const oldRoot = join(
    layout.versions,
    folderOf(old.version, old.builtAt),
    "node_modules",
    "novogent",
  );
  const nextRoot = join(
    layout.versions,
    folderOf(next.version, next.builtAt),
    "node_modules",
    "novogent",
  );
  writePackage(oldRoot, old.version, old.builtAt);
  writePackage(nextRoot, next.version, next.builtAt, trial);
  symlinkSync(oldRoot, layout.current);
  const now = new Date().toISOString();
  const state: InstallState = {
    schema: 1,
    version: old.version,
    language: "en",
    port: 5731,
    workspace: join(home, "workspace"),
    hermes: {
      mode: "separate",
      bin: join(home, "no-hermes"),
      agentDir: home,
      home: null,
      lockDir: null,
      version: null,
    },
    node: { source: "system", folder: "/usr/bin", version: "24.15.0" },
    access: { kind: "local" },
    service: "none",
    gatewayService: false,
    installedAt: now,
    updatedAt: now,
  };
  writeState(layout, state);
  mkdirSync(join(home, "data"), { recursive: true });
  const database = new DatabaseSync(layout.database);
  database.exec("CREATE TABLE note (text TEXT); INSERT INTO note VALUES ('kept');");
  database.close();
  return { home, layout, oldRoot, nextRoot };
}

const rowsOf = (layout: Layout) => {
  const database = new DatabaseSync(layout.database, { readOnly: true });
  try {
    return database
      .prepare("SELECT text FROM note")
      .all()
      .map((row) => row.text);
  } finally {
    database.close();
  }
};

test("repair and update --hermes stop before side effects if isolation is uncertain", async (t) => {
  const { home, layout, oldRoot, nextRoot } = installation(t, "");
  mkdirSync(join(home, "companions", "hermes-unverified"), { recursive: true });
  const { ui, said } = await recordingUi();
  const unexpected = () => Promise.reject(new Error("Unexpected maintenance"));
  ui.task = unexpected;
  ui.attach = unexpected;
  const warning = ui.t("hermes.shared", { names: ui.t("hermes.unknown") });
  assert.equal(await update(ui, home, nextRoot, true), 1);
  assert.deepEqual(said, [warning]);
  said.length = 0;
  assert.equal(await repair(ui, home, { restart: true }), null);
  assert.ok(said.includes(warning));
  assert.equal(existsSync(join(home, "backups")), false);
  assert.equal(realpathSync(layout.current), realpathSync(oldRoot));
  assert.equal(await update(ui, home, oldRoot, false), 0);
});

test("an update offers only a newer build, and refuses the same one and an older one", async (t) => {
  const { home, nextRoot, oldRoot } = installation(t, "");
  assert.deepEqual(pendingUpdate(home, nextRoot), { from: "0.0.1", to: "0.0.2" });
  assert.equal(pendingUpdate(home, oldRoot), null);

  const same = await recordingUi();
  assert.equal(await update(same.ui, home, oldRoot, false), 0);
  assert.match(same.said.join("\n"), /already runs this build/);

  symlinkSync(nextRoot, join(home, "current.next"));
  renameSync(join(home, "current.next"), join(home, "current"));
  const older = await recordingUi();
  assert.equal(await update(older.ui, home, oldRoot, false), 1);
  assert.match(older.said.join("\n"), /older than the installed 0\.0\.2/);
  assert.equal(realpathSync(join(home, "current")), realpathSync(nextRoot));
});

test("an update whose database changes fail on the copy changes nothing", async (t) => {
  const { home, layout, oldRoot, nextRoot } = installation(
    t,
    'console.error("no such table: missing"); process.exit(1);\n',
  );
  const { ui, said } = await recordingUi();
  assert.equal(await update(ui, home, nextRoot, false), 1);
  assert.match(said.join("\n"), /no such table: missing/);
  assert.match(said.join("\n"), /Nothing changed: Novogent 0\.0\.1 runs again/);
  assert.equal(realpathSync(layout.current), realpathSync(oldRoot));
  assert.equal(readInstallation(layout)?.version, "0.0.1");
  assert.equal(existsSync(nextRoot), false, "the version that failed is removed");
  assert.deepEqual(rowsOf(layout), ["kept"]);
});

test("a clean trial switches to the new version and keeps the database as it was saved", async (t) => {
  const { home, layout, nextRoot } = installation(
    t,
    'console.log(JSON.stringify({ applied: ["20261210000000_note"], problems: [] }));\n',
  );
  const { ui, said } = await recordingUi();
  assert.equal(await update(ui, home, nextRoot, false), 0);
  assert.match(said.join("\n"), /1 database change applies cleanly/);
  assert.equal(realpathSync(layout.current), realpathSync(nextRoot));
  assert.equal(readInstallation(layout)?.version, "0.0.2");
  const saved = join(home, "updates", folderOf("0.0.2", "2026-12-10T00:00:00.000Z"), "novogent.db");
  const copy = new DatabaseSync(saved, { readOnly: true });
  t.after(() => copy.close());
  assert.deepEqual(
    copy
      .prepare("SELECT text FROM note")
      .all()
      .map((row) => row.text),
    ["kept"],
  );
});

test("a trial that finds the migrated data unsound stops the update too", async (t) => {
  const { home, layout, oldRoot, nextRoot } = installation(
    t,
    'console.log(JSON.stringify({ applied: ["x"], problems: ["foreign key: bot row 3 -> company"] }));\n',
  );
  const { ui, said } = await recordingUi();
  assert.equal(await update(ui, home, nextRoot, false), 1);
  assert.match(said.join("\n"), /foreign key: bot row 3 -> company/);
  assert.equal(realpathSync(layout.current), realpathSync(oldRoot));
});
