import { randomUUID } from "node:crypto";
import { existsSync, lstatSync, readFileSync, realpathSync, renameSync, statSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";

import { MEMORY_NAMES } from "@novogent/db/binding-schema";
import { profileDirectory } from "@novogent/hermes";

import { recoveryLedger } from "../backup/ledger";
import type { Layout } from "../layout";
import type { InstallState } from "../state";
import { inspectOrigin, type Origin, type OriginBot, uncertain } from "./identity";
import { translateRecord } from "./records";

// Where the journals of the shipped single-home builds end. Several builds call themselves 0.0.3, so
// a version number cannot select a schema.
const shipped: ReadonlySet<unknown> = new Set([
  "20261218132613_chat_view",
  "20261218160410_steps_open",
  "20261218175550_lookout",
  "20261218185930_lookout_explained",
]);
const companyTables =
  "SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*' AND name <> '__drizzle_migrations'";
const journal = "SELECT name, hash FROM __drizzle_migrations ORDER BY id";

export function singleHomeStore(file: string) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    db.exec("PRAGMA trusted_schema = OFF");
    if (
      db
        .prepare("SELECT 1 FROM sqlite_schema WHERE name IN ('hermes_installation','bot_binding')")
        .get() ||
      !db
        .prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='__drizzle_migrations'")
        .get()
    )
      return false;
    if (
      !shipped.has(
        db.prepare("SELECT name FROM __drizzle_migrations ORDER BY id DESC LIMIT 1").get()?.name,
      )
    )
      return false;
    return db
      .prepare(companyTables)
      .all()
      .some(
        ({ name }) =>
          typeof name === "string" &&
          db.prepare(`SELECT 1 FROM ${quote(name)} LIMIT 1`).get() !== undefined,
      );
  } finally {
    db.close();
  }
}

const quote = (name: string) =>
  /^[a-z_][a-z0-9_]*$/i.test(name) ? `"${name}"` : uncertain("database", name);

/**
 * Columns the shipped builds have and a later migration drops, as `table.column`. Any other column
 * the new schema lacks stops the transfer. `carryTimeZones` moves this one.
 */
const dropped = new Set(["notification_setting.time_zone"]);

/** The builds took the zone from the person's device, so it stays the device's, not a choice. */
function carryTimeZones(source: DatabaseSync, db: DatabaseSync) {
  const keep = db.prepare(`
    INSERT INTO user_appearance (user_id, device_time_zone) VALUES (?, ?)
    ON CONFLICT (user_id) DO UPDATE SET device_time_zone = excluded.device_time_zone
  `);
  for (const { user_id, time_zone } of source
    .prepare("SELECT user_id, time_zone FROM notification_setting WHERE time_zone IS NOT NULL")
    .iterate())
    if (user_id !== undefined && time_zone !== undefined) keep.run(user_id, time_zone);
}

function copyRows(source: DatabaseSync, db: DatabaseSync, origin: Origin) {
  const before = source.prepare(journal).all();
  const after = db.prepare(journal).all();
  const last = before.at(-1)?.name;
  if (!shipped.has(last) || !isDeepStrictEqual(before, after.slice(0, before.length)))
    uncertain("database", String(last));
  if (
    source.prepare("PRAGMA integrity_check").get()?.integrity_check !== "ok" ||
    source.prepare("PRAGMA foreign_key_check").get() ||
    source.prepare("SELECT 1 FROM sqlite_schema WHERE type IN ('trigger','view')").get()
  )
    uncertain("database", "novogent.db");
  const tables = source.prepare(companyTables).all();
  for (const { name } of tables) {
    if (typeof name !== "string") uncertain("database", "novogent.db");
    const table = quote(name);
    const columns = source
      .prepare(`PRAGMA table_info(${table})`)
      .all()
      .filter((row) => !dropped.has(`${name}.${String(row.name)}`))
      .map((row) => quote(String(row.name)));
    const fields = columns.join(",");
    const query = `SELECT ${fields} FROM ${table} ORDER BY rowid`;
    const insert = db.prepare(
      `INSERT INTO ${table} (${fields}) VALUES (${columns.map(() => "?").join(",")})`,
    );
    for (const row of source.prepare(query).iterate()) {
      insert.run(...Object.values(translateRecord(name, row, origin)));
    }
    const saved = db.prepare(query).iterate();
    for (const row of source.prepare(query).iterate()) {
      const actual = saved.next();
      if (
        actual.done ||
        !isDeepStrictEqual({ ...actual.value }, translateRecord(name, row, origin))
      )
        uncertain("record", name);
    }
    if (!saved.next().done) uncertain("record", name);
  }
  carryTimeZones(source, db);
  // Honcho still names each Bot's memory by its profile; the server carries it once it runs.
  if (source.prepare("SELECT 1 FROM memory_space LIMIT 1").get())
    db.prepare("INSERT INTO memory_receipt (digest, applied) VALUES (?, 0)").run(MEMORY_NAMES);
}

/** Only the update's private, freshly migrated database receives the new identities. */
export async function transferSingleHome(
  layout: Layout,
  state: InstallState,
  file: string,
  trial: string,
) {
  const original = lstatSync(file, { bigint: true });
  const source = new DatabaseSync(file, { readOnly: true });
  try {
    source.exec("PRAGMA trusted_schema = OFF; BEGIN");
    const origin = await inspectOrigin(layout, state, source);
    const db = new DatabaseSync(trial);
    try {
      db.exec(
        "PRAGMA trusted_schema = OFF; PRAGMA foreign_keys = ON; BEGIN IMMEDIATE; PRAGMA defer_foreign_keys = ON",
      );
      const id = randomUUID();
      const enrolled = Math.min(...Array.from(origin.profiles.values(), (entry) => entry.since));
      db.prepare(
        "INSERT INTO hermes_installation (id,identity,is_primary,enrolled_at) VALUES (?,?,1,?)",
      ).run(id, origin.identity, enrolled);
      const bind = db.prepare(
        "INSERT INTO bot_binding (id,bot_id,installation_id,profile,proof,is_main,bound_at,retired_at) VALUES (?,?,?,?,?,?,?,?)",
      );
      for (const [name, entry] of origin.profiles) {
        bind.run(
          randomUUID(),
          entry.botId,
          id,
          name,
          entry.proof,
          Number(name === "default"),
          entry.since,
          null,
        );
      }
      copyRows(source, db, origin);
      const now = Date.now();
      for (const [name, { botId, since }] of origin.retired)
        bind.run(randomUUID(), botId, id, name, `deleted:${botId}`, 0, Math.min(since, now), now);
      db.exec("COMMIT");
    } finally {
      db.close();
    }
    recoveryLedger(trial);
    return { ...origin, original };
  } finally {
    source.close();
  }
}

function move(from: string, to: string) {
  if (existsSync(to) || realpathSync(from) !== from) uncertain("changed", from);
  renameSync(from, to);
}

/** Restore the very same directories if a rename, activation or service health check fails. */
export type Transfer = Awaited<ReturnType<typeof transferSingleHome>>;
export async function promoteTransfer(
  origin: Transfer,
  file: string,
  trial: string,
  saved: string,
) {
  const now = lstatSync(file, { bigint: true });
  if (
    now.ino !== origin.original.ino ||
    now.mtimeNs !== origin.original.mtimeNs ||
    now.size !== origin.original.size
  )
    uncertain("changed", file);
  if (readFileSync(join(origin.root, "install_id"), "utf8").trim() !== origin.identity)
    uncertain("changed", join(origin.root, "install_id"));
  const inverse: Array<() => void> = [];
  const undo = () => {
    while (inverse.length) inverse.pop()?.();
  };
  const moves: Array<[string, string]> = [];
  for (const [name, entry] of origin.profiles) {
    const current = await profileDirectory(origin.root, name);
    if (current?.proof !== entry.proof) uncertain("changed", name);
  }
  const bots: [string, OriginBot][] = [...origin.profiles, ...origin.retired];
  for (const [name, entry] of bots) {
    const old = join(origin.folders, name);
    const next = join(origin.folders, entry.botId);
    if (existsSync(old) !== (entry.folder !== null) || existsSync(next)) uncertain("changed", old);
    if (entry.folder !== null) {
      if (lstatSync(old, { bigint: true }).ino !== entry.folder) uncertain("changed", old);
      moves.push([old, next]);
    }
  }
  if (
    !lstatSync(file).isFile() ||
    lstatSync(file).nlink !== 1 ||
    statSync(file).dev !== statSync(trial).dev
  )
    uncertain("changed", file);
  for (const path of [file, trial]) {
    if (["-wal", "-shm", "-journal"].some((suffix) => existsSync(path + suffix)))
      uncertain("changed", path);
  }
  try {
    for (const [old, next] of moves) {
      move(old, next);
      inverse.push(() => move(next, old));
    }
    move(file, saved);
    inverse.push(() => move(saved, file));
    move(trial, file);
    inverse.push(() => move(file, trial));
    return undo;
  } catch (error) {
    undo();
    throw error;
  }
}
