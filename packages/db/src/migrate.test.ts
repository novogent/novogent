import assert from "node:assert/strict";
import {
  cpSync,
  existsSync,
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
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { createClient } from "@libsql/client";

import { createDb } from "./index.ts";
import { applyMigrations, savedCopyOf, startMigrations, trialMigrations } from "./migrate.ts";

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
  assert.equal(existsSync(savedCopyOf(file)), false);

  const next = join(folder, "migrations");
  cpSync(committed, next, { recursive: true });
  const add = (name: string, sql: string) => {
    mkdirSync(join(next, name));
    writeFileSync(join(next, name, "migration.sql"), sql);
  };
  add("29991231000000_one", "CREATE TABLE next_one (id integer);");
  const saved = await startMigrations(db, next);
  assert.equal(saved, savedCopyOf(file));
  assert.deepEqual(await tables(file), ["next_one"]);
  assert.deepEqual(await tables(savedCopyOf(file)), []);

  add(
    "29991231000001_two",
    "CREATE TABLE next_two (id integer);\n--> statement-breakpoint\nDROP TABLE missing;",
  );
  await assert.rejects(startMigrations(db, next));
  assert.deepEqual(await tables(file), ["next_one"]);
  assert.deepEqual(await tables(savedCopyOf(file)), [], "a failed start keeps the earlier copy");
  assert.deepEqual(
    readdirSync(folder).filter((name) => /trial|\.new/.test(name)),
    [],
  );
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
