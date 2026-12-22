import { randomUUID } from "node:crypto";
import { existsSync, lstatSync, readFileSync, realpathSync, renameSync, statSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";

import { profileDirectory } from "@novogent/hermes";

import { recoveryLedger } from "../backup/ledger";
import type { Layout } from "../layout";
import type { InstallState } from "../state";
import { inspectOrigin, type Origin, uncertain } from "./identity";
import { translateRecord } from "./records";

// The shipped single-home builds share this journal. A version number alone cannot select a schema.
const last = "20261218185930_lookout_explained";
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
      db.prepare("SELECT name FROM __drizzle_migrations ORDER BY id DESC LIMIT 1").get()?.name !==
      last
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

const quote = (name: string) => (/^[a-z_][a-z0-9_]*$/i.test(name) ? `"${name}"` : uncertain());

/**
 * Columns the shipped builds have and a later migration drops, as `table.column`. Any other column
 * the new schema lacks stops the transfer. A person's time zone comes from their device again when
 * they next open Novogent.
 */
const dropped = new Set(["notification_setting.time_zone"]);

export class ExternalMemory extends Error {}

function copyRows(source: DatabaseSync, db: DatabaseSync, origin: Origin) {
  const before = source.prepare(journal).all();
  const after = db.prepare(journal).all();
  if (
    before.at(-1)?.name !== last ||
    before.length !== after.findIndex((row) => row.name === last) + 1 ||
    !isDeepStrictEqual(before, after.slice(0, before.length))
  )
    uncertain();
  if (
    source.prepare("PRAGMA integrity_check").get()?.integrity_check !== "ok" ||
    source.prepare("PRAGMA foreign_key_check").get() ||
    source.prepare("SELECT 1 FROM sqlite_schema WHERE type IN ('trigger','view')").get()
  )
    uncertain();
  // External memory has its own namespaces. Adopting an empty namespace would hide existing facts.
  if (source.prepare("SELECT 1 FROM memory_space LIMIT 1").get()) throw new ExternalMemory();
  const tables = source.prepare(companyTables).all();
  for (const { name } of tables) {
    if (typeof name !== "string") uncertain();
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
        uncertain();
    }
    if (!saved.next().done) uncertain();
  }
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
        "INSERT INTO bot_binding (id,bot_id,installation_id,profile,proof,is_main,bound_at) VALUES (?,?,?,?,?,?,?)",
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
        );
      }
      copyRows(source, db, origin);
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
  if (existsSync(to) || realpathSync(from) !== from) uncertain();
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
    uncertain();
  if (readFileSync(join(origin.root, "install_id"), "utf8").trim() !== origin.identity) uncertain();
  const inverse: Array<() => void> = [];
  const undo = () => {
    while (inverse.length) inverse.pop()?.();
  };
  const moves: Array<[string, string]> = [];
  for (const [name, entry] of origin.profiles) {
    const current = await profileDirectory(origin.root, name);
    if (current?.proof !== entry.proof) uncertain();
    const old = join(origin.folders, name);
    const next = join(origin.folders, entry.botId);
    if (existsSync(old) !== (entry.folder !== null) || existsSync(next)) uncertain();
    if (entry.folder !== null) {
      if (lstatSync(old, { bigint: true }).ino !== entry.folder) uncertain();
      moves.push([old, next]);
    }
  }
  if (
    !lstatSync(file).isFile() ||
    lstatSync(file).nlink !== 1 ||
    statSync(file).dev !== statSync(trial).dev
  )
    uncertain();
  for (const path of [file, trial]) {
    if (["-wal", "-shm", "-journal"].some((suffix) => existsSync(path + suffix))) uncertain();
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
