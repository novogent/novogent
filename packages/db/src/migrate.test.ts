import assert from "node:assert/strict";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

import { createClient } from "@libsql/client";

import { createDb } from "./index.ts";
import { applyMigrations, startMigrations, trialMigrations } from "./migrate.ts";
import { savedCopies } from "./saved-copies.ts";

const committed = join(dirname(fileURLToPath(import.meta.url)), "migrations");

test("the committed migrations build a sound database, and a second trial applies nothing", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "novogent-trial-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, "novogent.db");

  const first = await trialMigrations(file, committed);
  assert.equal(
    first.applied.length,
    readdirSync(committed).filter((name) => !name.includes(".")).length,
  );
  assert.deepEqual(first.problems, []);

  const again = await trialMigrations(file, committed);
  assert.deepEqual(again, { applied: [], problems: [] });
});

test("a migration that fails throws and leaves the database as it was", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "novogent-trial-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, "novogent.db");
  await trialMigrations(file, committed);

  const broken = join(folder, "migrations");
  cpSync(committed, broken, { recursive: true });
  const next = join(broken, "29991231000000_broken");
  cpSync(join(broken, readdirSync(broken).sort().at(-1) ?? ""), next, { recursive: true });
  writeFileSync(
    join(next, "migration.sql"),
    "CREATE TABLE `trial_marker` (`id` integer);\n--> statement-breakpoint\nALTER TABLE `no_such_table` ADD `x` integer;\n",
  );

  await assert.rejects(trialMigrations(file, broken));
  const client = createClient({ url: `file:${file}` });
  t.after(() => client.close());
  const marker = await client.execute(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'trial_marker'",
  );
  assert.equal(marker.rows.length, 0, "the failed batch rolled back");
});

test("a start keeps the database as it was before a migration, and one that fails its trial changes nothing", async (t) => {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), "novogent-start-")));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, "novogent.db");
  const db = createDb({ DATABASE_URL: `file:${file}` });
  t.after(() => db.$client.close());
  const tables = async (path: string) => {
    const client = createClient({ url: `file:${path}` });
    const { rows } = await client.execute(
      "SELECT name FROM sqlite_master WHERE name GLOB 'next_*'",
    );
    client.close();
    return rows.map((row) => row.name);
  };
  assert.equal(await startMigrations(db, committed), null, "a new database has nothing to keep");
  assert.equal(await startMigrations(db, committed), null, "nor has one that is up to date");
  assert.deepEqual(savedCopies(file), []);

  const next = join(folder, "migrations");
  cpSync(committed, next, { recursive: true });
  const add = (name: string, sql: string) => {
    mkdirSync(join(next, name));
    writeFileSync(join(next, name, "migration.sql"), sql);
  };
  add("29991231000000_one", "CREATE TABLE next_one (id integer);");
  const saved = await startMigrations(db, next);
  assert.ok(saved);
  const [copy, ...others] = savedCopies(file);
  assert.equal(copy?.path, saved);
  assert.equal(copy?.lastMigration, readdirSync(committed).sort().at(-1));
  assert.deepEqual(others, []);
  assert.deepEqual(await tables(file), ["next_one"]);
  assert.deepEqual(await tables(saved), []);

  add(
    "29991231000001_two",
    "CREATE TABLE next_two (id integer);\n--> statement-breakpoint\nDROP TABLE missing;",
  );
  await assert.rejects(startMigrations(db, next));
  assert.deepEqual(await tables(file), ["next_one"]);
  assert.deepEqual(
    savedCopies(file).map(({ path }) => path),
    [saved],
    "a failed start keeps the earlier copy and adds none",
  );
  assert.deepEqual(
    readdirSync(folder).filter((name) => /trial|\.new/.test(name)),
    [],
  );
});

/** A database at the committed schema with a folder of migrations a test adds to. */
async function growing(t: TestContext) {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), "novogent-grow-")));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, "novogent.db");
  const db = createDb({ DATABASE_URL: `file:${file}` });
  t.after(() => db.$client.close());
  await startMigrations(db, committed);
  const next = join(folder, "migrations");
  cpSync(committed, next, { recursive: true });
  const add = (turn: number) => {
    const name = `2999123100000${turn}_step`;
    mkdirSync(join(next, name));
    writeFileSync(join(next, name, "migration.sql"), `CREATE TABLE next_${turn} (id integer);`);
    return name;
  };
  return { file, db, next, add };
}

test("the last three saved databases stay, and a disk without room for one stops the start", async (t) => {
  const { file, db, next, add } = await growing(t);
  writeFileSync(`${file}.before-update`, "the copy of an earlier version");
  const names = [];
  for (const turn of [1, 2, 3, 4]) {
    names.push(add(turn));
    assert.ok(await startMigrations(db, next));
  }
  assert.deepEqual(
    savedCopies(file).map(({ lastMigration }) => lastMigration),
    [names[2], names[1], names[0]],
  );

  add(5);
  const kept = savedCopies(file);
  await assert.rejects(
    startMigrations(db, next, () => 1024 ** 2),
    /no room for this update.*The database is unchanged/,
  );
  assert.deepEqual(savedCopies(file), kept);
  const made = await db.$client.execute("SELECT name FROM sqlite_master WHERE name = 'next_5'");
  assert.equal(made.rows.length, 0);
});

test("a version refuses a database a newer one changed and names the copy it can open", async (t) => {
  const { file, db, next, add } = await growing(t);
  const newer = add(1);
  const saved = await startMigrations(db, next);
  assert.ok(saved);
  await db.$client.execute("PRAGMA wal_checkpoint(TRUNCATE)");
  const before = readFileSync(file);
  await assert.rejects(startMigrations(db, committed), (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.match(error.message, /newer version of Novogent changed this database/);
    assert.ok(error.message.includes(newer));
    assert.ok(error.message.includes(saved));
    return true;
  });
  assert.deepEqual(readFileSync(file), before);
  assert.equal(await startMigrations(db, next), null, "the newer version still opens it");
});

test("trial and startup refuse a populated pre-binding store before changing it", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "novogent-pre-binding-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, "novogent.db");
  const db = createDb({ DATABASE_URL: `file:${file}` });
  t.after(() => db.$client.close());
  await db.$client.execute("CREATE TABLE org_member (id TEXT PRIMARY KEY)");
  await db.$client.execute("INSERT INTO org_member VALUES ('bot:ada')");
  const before = await db.$client.execute("SELECT name FROM sqlite_master ORDER BY name");
  await assert.rejects(trialMigrations(file, committed), /predates company Bot IDs/);
  await assert.rejects(applyMigrations(db, committed), /predates company Bot IDs/);
  const after = await db.$client.execute("SELECT name FROM sqlite_master ORDER BY name");
  assert.deepEqual(after.rows, before.rows);
  const kept = await db.$client.execute("SELECT id FROM org_member");
  assert.deepEqual(
    kept.rows.map((row) => row.id),
    ["bot:ada"],
  );
});

test("trial and startup refuse unbound records even with the current schema", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "novogent-unbound-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, "novogent.db");
  const db = createDb({ DATABASE_URL: `file:${file}` });
  t.after(() => db.$client.close());
  await applyMigrations(db, committed);
  await db.$client.execute("INSERT INTO org_member (id) VALUES ('bot:ada')");
  const before = readFileSync(file);
  await assert.rejects(trialMigrations(file, committed), /unbound Bot references/);
  await assert.rejects(applyMigrations(db, committed), /unbound Bot references/);
  assert.deepEqual(readFileSync(file), before);
});
