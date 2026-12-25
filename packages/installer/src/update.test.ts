import assert from "node:assert/strict";
import {
  cpSync,
  existsSync,
  readFileSync,
  readdirSync,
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
import { delimiter, dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { trialMigrations } from "@novogent/db/migrate";

import { rollback, uninstall } from "./manage.ts";
import { changeAccess, AccessError } from "./access-change.ts";
import { workspaceAddress, workspaceOrigin } from "./workspaces.ts";
import { transferSingleHome, promoteTransfer } from "./single-home/transfer.ts";
import { recoveryLedger } from "./backup/ledger.ts";
import { layoutOf, type Layout } from "./layout.ts";
import { repair } from "./repair.ts";
import { readInstallation, writeState, type InstallState } from "./state.ts";
import { createTranslate } from "./strings.ts";
import type { Ui } from "./ui.ts";
import { honchoFiles } from "./steps/honcho.ts";
import { checkUpdate, pendingUpdate, update } from "./update.ts";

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
    JSON.stringify({
      name: "novogent",
      version,
      novogent: { commit: null, builtAt, workspaces: trial ? 1 : undefined },
    }),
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
  const home = mkdtempSync(join(realpathSync(tmpdir()), "novogent-update-"));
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

test("going back stops while the older version could not open the database, and names the saved one", async (t) => {
  const { home, layout, nextRoot } = installation(
    t,
    'console.log(JSON.stringify({ applied: ["20261210000000_note"], problems: [] }));\n',
  );
  const { ui, said } = await recordingUi();
  assert.equal(await update(ui, home, nextRoot, false), 0, said.join("\n"));
  const database = new DatabaseSync(layout.database);
  database.exec(
    "CREATE TABLE __drizzle_migrations (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO __drizzle_migrations (name) VALUES ('20261210000000_note');",
  );
  database.close();
  assert.equal(await rollback(ui, home), 1);
  assert.equal(realpathSync(layout.current), realpathSync(nextRoot));
  const saved = join(home, "updates", folderOf("0.0.2", "2026-12-10T00:00:00.000Z"), "novogent.db");
  assert.ok(said.at(-1)?.includes(saved), said.join("\n"));
});

/** Every file and link under the installation with its content, to show that nothing changed. */
const filesIn = (home: string) =>
  readdirSync(home, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !/-(?:wal|shm)$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((file) => !file.startsWith(join(home, "backups")))
    .sort()
    .map((file) => [file, readFileSync(file, "base64")]);

test("a check tries the database changes on a copy and leaves the installation as it was", async (t) => {
  const clean = installation(
    t,
    'console.log(JSON.stringify({ applied: ["20261210000000_note"], problems: [] }));\n',
  );
  const before = filesIn(clean.home);
  const { ui, said } = await recordingUi();
  assert.equal(await checkUpdate(ui, clean.home, clean.nextRoot, false), 0, said.join("\n"));
  assert.match(said.join("\n"), /1 database change applies cleanly/);
  assert.match(said.join("\n"), /Nothing changed: Novogent 0\.0\.1 kept running/);
  assert.deepEqual(filesIn(clean.home), before);
  assert.equal(realpathSync(clean.layout.current), realpathSync(clean.oldRoot));

  const broken = installation(t, 'console.error("no such table: missing"); process.exit(1);\n');
  const refused = await recordingUi();
  assert.equal(await checkUpdate(refused.ui, broken.home, broken.nextRoot, false), 1);
  assert.match(refused.said.join("\n"), /no such table: missing/);
  assert.equal(readInstallation(broken.layout)?.version, "0.0.1");
});

test(
  "an update counts memory's database in the room it needs and stops before it starts",
  { skip: process.platform === "win32" },
  async (t) => {
    const { home, layout, oldRoot, nextRoot } = installation(t, "");
    const path = process.env.PATH;
    t.after(() => {
      process.env.PATH = path;
    });
    const tools = join(home, "tools");
    mkdirSync(tools);
    writeFileSync(
      join(tools, "docker"),
      '#!/bin/sh\ncase "$*" in\n  *pg_database_size*) echo 1125899906842624 ;;\n  *) echo api ;;\nesac\n',
      { mode: 0o755 },
    );
    process.env.PATH = `${tools}${delimiter}${path ?? ""}`;
    const { env } = honchoFiles(home);
    mkdirSync(dirname(env), { recursive: true });
    writeFileSync(env, "", { mode: 0o600 });
    for (const run of [checkUpdate, update]) {
      const { ui, said } = await recordingUi();
      assert.equal(await run(ui, home, nextRoot, false), 1);
      assert.match(said.join("\n"), /The update needs 107374\d+ MB free/);
    }
    assert.equal(realpathSync(layout.current), realpathSync(oldRoot));
  },
);

/** A Hermes at `version`, which its own update brings to `after`. */
function stubHermes(layout: Layout, version: string, after: string) {
  const state = readInstallation(layout);
  assert.ok(state);
  const file = join(layout.home, "hermes-version");
  writeFileSync(file, version);
  writeFileSync(
    state.hermes.bin,
    `#!/bin/sh\necho "Hermes Agent v$(cat '${file}') (2026.12.20) · stable"\n`,
    { mode: 0o755 },
  );
  const ran: string[][] = [];
  const attach = (_command: string, args: readonly string[]) => {
    ran.push([...args]);
    writeFileSync(file, after);
    return Promise.resolve(0);
  };
  return { ran, attach };
}

test(
  "an update brings a Hermes older than it needs up after the trial, and stops unchanged when that fails",
  { skip: process.platform === "win32" },
  async (t) => {
    const trial = "console.log(JSON.stringify({ applied: [], problems: [] }));\n";
    const stuck = installation(t, trial);
    const old = stubHermes(stuck.layout, "0.9.0", "0.9.0");
    const refused = await recordingUi();
    refused.ui.attach = old.attach;
    assert.equal(await update(refused.ui, stuck.home, stuck.nextRoot, false), 1);
    assert.deepEqual(old.ran, [["update"]]);
    assert.match(refused.said.join("\n"), /Hermes is still at 0\.9\.0/);
    assert.equal(realpathSync(stuck.layout.current), realpathSync(stuck.oldRoot));
    assert.equal(readInstallation(stuck.layout)?.version, "0.0.1");

    const ready = installation(t, trial);
    const fresh = stubHermes(ready.layout, "0.9.0", "99.0.0");
    const { ui, said } = await recordingUi();
    ui.attach = fresh.attach;
    assert.equal(await update(ui, ready.home, ready.nextRoot, false), 0, said.join("\n"));
    assert.deepEqual(fresh.ran, [["update"]]);
    assert.match(said.join("\n"), /not been tested with Hermes 99\.0\.0/);
    const state = readInstallation(ready.layout);
    assert.deepEqual([state?.version, state?.hermes.version], ["0.0.2", "99.0.0"]);
  },
);

function addWorkspace(primary: Layout) {
  const state = readInstallation(primary);
  assert.ok(state);
  const record = { id: "ws-" + "a".repeat(32), name: "Second", port: 5841 };
  writeFileSync(
    join(primary.home, "workspaces.json"),
    JSON.stringify({ schema: 1, primary: "main", workspaces: [record] }),
  );
  const child = layoutOf(join(primary.home, "workspaces", record.id));
  const workspace = join(child.home, "workspace");
  for (const path of [child.hermesHome, workspace, join(child.home, "data")])
    mkdirSync(path, { recursive: true });
  writeState(child, {
    ...state,
    workspace,
    port: record.port,
    hermes: { ...state.hermes, home: child.hermesHome, lockDir: child.hermesLocks },
  });
  writeFileSync(child.secret, "x".repeat(40));
  writeFileSync(child.ownerCode, "owner");
  const database = new DatabaseSync(child.database);
  database.exec("CREATE TABLE note (text TEXT); INSERT INTO note VALUES ('second');");
  database.close();
  return { child, record };
}

test("sibling access returns the shared port and refuses a hostname already in use before writing proxy files", async (t) => {
  const { home, layout } = installation(t, "");
  const { child, record } = addWorkspace(layout);
  const input = {
    step: <T>(_step: string, work: () => Promise<T>) => work(),
    signIn: () => Promise.reject(new Error("unexpected login")),
  };
  const local = await changeAccess(child.home, { kind: "local" }, input);
  assert.deepEqual(local.addresses, [workspaceOrigin(record.id, 5731)]);
  const saved = readInstallation(child);
  assert.ok(saved);
  assert.equal(workspaceAddress(child, saved), local.addresses[0]);
  const url = "https://studio.example.test";
  await changeAccess(home, { kind: "proxy", url, remote: null }, input);
  await assert.rejects(
    changeAccess(child.home, { kind: "proxy", url: url + ":8443", remote: null }, input),
    (error: unknown) => error instanceof AccessError && error.problem === "addressUsed",
  );
  assert.equal(existsSync(join(child.home, "proxy")), false);
});

test("every workspace is saved and tried before changing the one installed build", async (t) => {
  const { home, layout, nextRoot } = installation(
    t,
    "console.log(JSON.stringify({applied:[],problems:[]}));",
  );
  const { child, record } = addWorkspace(layout);
  const { ui, said } = await recordingUi();
  assert.equal(await update(ui, home, nextRoot, false), 0, said.join("\n"));
  assert.equal(readInstallation(child)?.version, "0.0.2");
  const saved = join(
    home,
    "updates",
    folderOf("0.0.2", "2026-12-10T00:00:00.000Z"),
    "workspaces",
    record.id,
    "novogent.db",
  );
  assert.deepEqual(rowsOf({ ...child, database: saved }), ["second"]);
  assert.deepEqual(rowsOf(layout), ["kept"]);
  assert.equal(await rollback(ui, home), 1);
  assert.equal(await uninstall(ui, home, true), 1);
  assert.equal(realpathSync(layout.current), nextRoot);
  assert.deepEqual(rowsOf(child), ["second"]);
});

test("a rejected trial in the second workspace leaves both on their original version", async (t) => {
  const { home, layout, nextRoot, oldRoot } = installation(
    t,
    'console.log(JSON.stringify({applied:[],problems:process.argv[2].includes("workspaces") ? ["second failed"] : []}));',
  );
  const { child } = addWorkspace(layout);
  const { ui, said } = await recordingUi();
  assert.equal(await update(ui, home, nextRoot, false), 1);
  assert.ok(said.includes("second failed"));
  assert.equal(realpathSync(layout.current), oldRoot);
  assert.equal(readInstallation(child)?.version, "0.0.1");
  assert.deepEqual(rowsOf(layout), ["kept"]);
  assert.deepEqual(rowsOf(child), ["second"]);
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

const LAST = "20261218185930_lookout_explained";

async function singleHome(t: TestContext, last = LAST) {
  const site = installation(
    t,
    `
    import { copyFileSync,existsSync } from "node:fs";
    const file=process.argv[2];
    if(!existsSync(file))copyFileSync(new URL("./schema.db",import.meta.url),file);
    console.log(JSON.stringify({applied:[],problems:[]}));
  `,
  );
  const { home, layout, oldRoot, nextRoot } = site;
  writeFileSync(
    join(nextRoot, "server", "adopt-company.mjs"),
    "console.log(JSON.stringify({ people: 2, unclaimed: 3 }));",
  );
  const state = readInstallation(layout);
  assert.ok(state);
  state.hermes.home = layout.hermesHome;
  writeState(layout, state);
  const root = layout.hermesHome;
  const bot = join(root, "profiles", "sales");
  const folder = join(state.workspace, "bots", "sales");
  mkdirSync(bot, { recursive: true });
  mkdirSync(join(root, "plugins"));
  mkdirSync(join(oldRoot, "hermes-plugin"));
  const link = join(layout.current, "hermes-plugin");
  symlinkSync(link, join(root, "plugins", "novogent"), "dir");
  writeFileSync(join(layout.home, "plugin-enabled"), `${root}\n${link}\n`);
  writeFileSync(join(root, "install_id"), "1".repeat(32));
  for (const path of [bot, root]) writeFileSync(join(path, "config.yaml"), "{}");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "report.md"), "sales");
  const history = new DatabaseSync(join(bot, "state.db"));
  history.exec("CREATE TABLE messages(tool_name text,timestamp real)");
  const migrations = join(import.meta.dirname, "../../db/src/migrations");
  for (const name of readdirSync(migrations)) {
    if (name <= last)
      cpSync(join(migrations, name), join(oldRoot, "migrations", name), { recursive: true });
  }
  cpSync(migrations, join(nextRoot, "migrations"), { recursive: true });
  renameSync(layout.database, join(home, "unused.db"));
  await trialMigrations(layout.database, join(oldRoot, "migrations"));
  await trialMigrations(join(nextRoot, "server", "schema.db"), migrations);
  const old = new DatabaseSync(layout.database);
  old.exec(`
    INSERT INTO user(id,name,email) VALUES ('owner','Owner','owner@example.invalid');
    INSERT INTO notification_setting(user_id,quiet_start,quiet_end,time_zone)
      VALUES ('owner',1320,420,'Europe/Istanbul');
    INSERT INTO org_member(id,reports_to) VALUES ('bot:sales','bot:default');
    INSERT INTO budget_rule(id,team,limit_cents,warn_percent) VALUES ('team:bot:sales','bot:sales',400,50);
    INSERT INTO audit_entry(id,actor_kind,actor_id,subject,subject_id,after)
      VALUES ('change','bot','sales','member','bot:sales','{"reportsTo":"bot:default","title":"sales"}');
    INSERT INTO decision(id,actor_kind,actor_id,settled_by_kind,settled_by,bot_id,kind,status)
      VALUES ('decision','bot','sales','bot','default','sales','draft','settled');
    INSERT INTO goal(id,title,target,unit,source_file) VALUES ('goal','sales',5,'orders','bots/sales/report.md');
    INSERT INTO bot_action(id,bot_id,tool,outcome,summary,duration_ms) VALUES ('call','sales','list','ok','sales',2);
  `);
  const call = old.prepare("SELECT at FROM bot_action").get();
  assert.ok(call && typeof call.at === "number");
  history.prepare("INSERT INTO messages VALUES ('list',?)").run(call.at / 1000);
  history.close();
  old.close();
  return { ...site, folder, bot, state };
}

test("update transfers a single-home company and keeps its original database, IDs and files paired", async (t) => {
  const { home, layout, nextRoot, folder, state } = await singleHome(t);
  const { ui, said } = await recordingUi();
  assert.equal(await update(ui, home, nextRoot, false), 0, said.join("\n"));
  const [primary] = recoveryLedger(layout.database);
  assert.equal(primary?.bindings.length, 2);
  const sales = primary?.bindings.find((row) => row.profile === "sales")?.botId;
  const main = primary?.bindings.find((row) => row.profile === "default")?.botId;
  assert.ok(sales && main && sales !== main);
  const db = new DatabaseSync(layout.database, { readOnly: true });
  t.after(() => db.close());
  assert.equal(db.prepare("SELECT id FROM user").get()?.id, "owner");
  assert.equal(db.prepare("SELECT quiet_start FROM notification_setting").get()?.quiet_start, 1320);
  const zones = db.prepare("SELECT time_zone, device_time_zone FROM user_appearance").all();
  assert.deepEqual(
    zones.map((row) => ({ ...row })),
    [{ time_zone: null, device_time_zone: "Europe/Istanbul" }],
  );
  assert.match(said.join("\n"), /Nothing shows who set 3 routines and cards/);
  assert.equal(db.prepare("SELECT bot_id FROM bot_action").get()?.bot_id, sales);
  assert.equal(db.prepare("SELECT id FROM budget_rule").get()?.id, `team:bot:${sales}`);
  assert.equal(db.prepare("SELECT reports_to FROM org_member").get()?.reports_to, `bot:${main}`);
  assert.equal(db.prepare("SELECT settled_by FROM decision").get()?.settled_by, main);
  const audit = db.prepare("SELECT * FROM audit_entry").get();
  assert.equal(audit?.actor_id, sales);
  assert.equal(audit?.subject_id, `bot:${sales}`);
  assert.deepEqual(JSON.parse(String(audit?.after)), { reportsTo: `bot:${main}`, title: "sales" });
  const relative = `bots/${sales}/report.md`;
  assert.equal(db.prepare("SELECT source_file FROM goal").get()?.source_file, relative);
  assert.equal(readFileSync(join(state.workspace, relative), "utf8"), "sales");
  assert.equal(existsSync(folder), false);
  const saved = new DatabaseSync(join(home, "updates", "0.0.2-20261210000000", "novogent.db"), {
    readOnly: true,
  });
  t.after(() => saved.close());
  assert.equal(saved.prepare("SELECT bot_id FROM bot_action").get()?.bot_id, "sales");
  assert.equal(await rollback(ui, home), 1);
  assert.equal(realpathSync(layout.current), realpathSync(nextRoot));
  assert.equal(await update(ui, home, nextRoot, false), 0);
  assert.deepEqual(recoveryLedger(layout.database), [primary]);
});

test("a check runs a single-home company's transfer on a copy, and the update still runs after it", async (t) => {
  const { home, nextRoot, state } = await singleHome(t);
  const before = [filesIn(home), filesIn(state.workspace)];
  const { ui, said } = await recordingUi();
  assert.equal(await checkUpdate(ui, home, nextRoot, false), 0, said.join("\n"));
  assert.match(said.join("\n"), /Nothing shows who set 3 routines and cards/);
  assert.match(said.join("\n"), /novogent rollback cannot undo it/);
  assert.deepEqual([filesIn(home), filesIn(state.workspace)], before);
  assert.equal(await update(ui, home, nextRoot, false), 0, said.join("\n"));
});

test("a failed launch can restore the same database and Bot directory", async (t) => {
  const { home, layout, nextRoot, folder, state } = await singleHome(t);
  const old = readFileSync(layout.database);
  const second = join(nextRoot, "server", "schema.db");
  const origin = await transferSingleHome(layout, state, layout.database, second);
  const saved = join(home, "saved.db");
  const restore = await promoteTransfer(origin, layout.database, second, saved);
  assert.equal(existsSync(folder), false);
  assert.equal(recoveryLedger(layout.database).length, 1);
  restore();
  assert.deepEqual(readFileSync(layout.database), old);
  assert.equal(readFileSync(join(folder, "report.md"), "utf8"), "sales");
});

test("the first 0.0.3 build, whose journal ends earlier, transfers too", async (t) => {
  const { home, layout, nextRoot } = await singleHome(t, "20261218132613_chat_view");
  const { ui, said } = await recordingUi();
  assert.equal(await update(ui, home, nextRoot, false), 0, said.join("\n"));
  assert.equal(recoveryLedger(layout.database)[0]?.bindings.length, 2);
});

test("a deleted Bot keeps its records and files, and other things in the folder stay", async (t) => {
  const { home, layout, nextRoot, folder, state } = await singleHome(t);
  const bots = join(folder, "..");
  mkdirSync(join(bots, "gone"));
  writeFileSync(join(bots, "gone", "plan.md"), "gone");
  writeFileSync(join(bots, ".DS_Store"), "");
  mkdirSync(join(bots, "Old files"));
  const old = new DatabaseSync(layout.database);
  old.exec(`
    INSERT INTO bot_action(id,bot_id,tool,outcome,summary,duration_ms) VALUES ('last','gone','list','ok','gone',2);
    INSERT INTO goal(id,title,target,unit,source_file) VALUES ('plan','gone',5,'orders','bots/gone/plan.md');
  `);
  old.close();
  const { ui, said } = await recordingUi();
  assert.equal(await update(ui, home, nextRoot, false), 0, said.join("\n"));
  assert.match(said.join("\n"), /records and files of deleted Bots .*: gone\./);
  assert.equal(recoveryLedger(layout.database)[0]?.bindings.length, 2);
  const db = new DatabaseSync(layout.database, { readOnly: true });
  t.after(() => db.close());
  const gone = db.prepare("SELECT * FROM bot_binding WHERE profile = 'gone'").get();
  assert.ok(gone && gone.retired_at !== null);
  const call = db.prepare("SELECT bot_id, at FROM bot_action WHERE id = 'last'").get();
  assert.equal(call?.bot_id, gone.bot_id);
  assert.ok(Number(gone.bound_at) <= Number(call?.at));
  const file = String(
    db.prepare("SELECT source_file FROM goal WHERE id = 'plan'").get()?.source_file,
  );
  assert.equal(file, `bots/${String(gone.bot_id)}/plan.md`);
  assert.equal(readFileSync(join(state.workspace, file), "utf8"), "gone");
  assert.deepEqual(
    readdirSync(bots)
      .filter((name) => !name.startsWith("b~"))
      .sort(),
    [".DS_Store", "Old files"],
  );
});

test("connected memory comes along and waits for the server to carry its names", async (t) => {
  const { home, layout, nextRoot } = await singleHome(t);
  const old = new DatabaseSync(layout.database);
  old.exec(`
    INSERT INTO memory_service (id,enabled,url,recall_tokens,memory_bot) VALUES ('memory',1,'http://127.0.0.1',1,'sales');
    INSERT INTO memory_space (id,service_id,kind,workspace,key) VALUES ('own','memory','private','local','fixture');
  `);
  old.close();
  const { ui, said } = await recordingUi();
  assert.equal(await update(ui, home, nextRoot, false), 0, said.join("\n"));
  const db = new DatabaseSync(layout.database, { readOnly: true });
  t.after(() => db.close());
  assert.equal(db.prepare("SELECT workspace FROM memory_space").get()?.workspace, "local");
  assert.match(
    String(db.prepare("SELECT memory_bot FROM memory_service").get()?.memory_bot),
    /^b~/,
  );
  assert.deepEqual(
    { ...db.prepare("SELECT * FROM memory_receipt").get() },
    {
      digest: "memory-names",
      applied: 0,
    },
  );
});

test(
  "a transfer that is refused leaves Hermes at its version",
  { skip: process.platform === "win32" },
  async (t) => {
    const { home, layout, nextRoot, bot } = await singleHome(t);
    const hermes = stubHermes(layout, "0.9.0", "99.0.0");
    writeFileSync(join(bot, "profile.yaml"), "previous_names: [other]");
    const { ui, said } = await recordingUi();
    ui.attach = hermes.attach;
    assert.equal(await update(ui, home, nextRoot, false), 1);
    assert.match(said.join("\n"), /The Bot sales had another name/);
    assert.deepEqual(hermes.ran, []);
  },
);

for (const [reason, said] of [
  ["renamed profile", /The Bot sales had another name/],
  ["another Bot's history", /recorded for the Bot sales are in another Bot's history/],
  ["different journal", /not one a released version wrote/],
  ["earlier activity", /org_member bot:sales \(sales\) is older/],
  ["linked folder", /bots\/gone is a link/],
  ["access that cannot be settled", /no such column: superadmin/],
] as const) {
  test(`update leaves the old company intact on ${reason}`, async (t) => {
    const { home, layout, nextRoot, oldRoot, folder, bot } = await singleHome(t);
    const db = new DatabaseSync(layout.database);
    if (reason === "renamed profile")
      writeFileSync(join(bot, "profile.yaml"), "previous_names: [other]");
    if (reason === "another Bot's history")
      renameSync(join(bot, "state.db"), join(layout.hermesHome, "state.db"));
    if (reason === "different journal")
      db.exec("UPDATE __drizzle_migrations SET hash='changed' WHERE id=1");
    if (reason === "earlier activity") db.exec("UPDATE org_member SET updated_at=1");
    if (reason === "linked folder") symlinkSync(folder, join(folder, "..", "gone"), "dir");
    if (reason === "access that cannot be settled")
      writeFileSync(
        join(nextRoot, "server", "adopt-company.mjs"),
        'console.error("no such column: superadmin"); process.exit(1);',
      );
    db.close();
    const before = readFileSync(layout.database);
    const recorded = await recordingUi();
    assert.equal(await update(recorded.ui, home, nextRoot, false), 1);
    assert.match(recorded.said.join("\n"), said);
    assert.deepEqual(readFileSync(layout.database), before);
    assert.equal(readFileSync(join(folder, "report.md"), "utf8"), "sales");
    assert.equal(realpathSync(layout.current), realpathSync(oldRoot));
    assert.equal(existsSync(nextRoot), false);
  });
}
