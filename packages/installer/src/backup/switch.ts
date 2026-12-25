import { randomUUID } from "node:crypto";
import {
  closeSync,
  existsSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";

import { z } from "zod";

import { BackupError } from "./errors";
import { markAlive, processMark } from "./running";
import { backupFiles } from "./settings";

interface Change {
  live: string;
  staged: string | null;
  aside: string;
  retainRuntime?: boolean;
}

const identitySchema = z.string().regex(/^[df]:\d+:\d+:-?\d+$/);
const journalSchema = z.strictObject({
  home: z.string(),
  changes: z
    .array(
      z.strictObject({
        live: z.string(),
        staged: z.string().nullable(),
        aside: z.string(),
        original: identitySchema.nullable(),
        incoming: identitySchema.nullable(),
        retained: z.array(
          z.strictObject({ name: z.enum(["hermes-agent", "installs"]), id: identitySchema }),
        ),
      }),
    )
    .min(1),
});
type Journal = z.infer<typeof journalSchema>;

function requireSafe(condition: boolean): void {
  if (!condition) throw new Error("Unsafe or inconsistent restore generation");
}

function directory(path: string) {
  // macOS exposes its system temporary folders through /var and /tmp.
  const actual =
    process.platform === "darwin" ? path.replace(/^\/(var|tmp)(?=\/|$)/, "/private/$1") : path;
  requireSafe(realpathSync(path) === actual && lstatSync(path).isDirectory());
  return actual;
}

function journalFolder(home: string) {
  const parent = backupFiles(home).folder;
  directory(home);
  if (lstatSync(parent, { throwIfNoEntry: false })) directory(parent);
  return join(parent, ".switch");
}

function validatePaths(home: string, changes: readonly Change[]) {
  const paths = new Set<string>();
  function add(path: string) {
    requireSafe(resolve(path) === path && dirname(path) !== path);
    const physical = join(directory(dirname(path)), basename(path));
    const key = process.platform === "linux" ? physical : physical.normalize().toLowerCase();
    for (const other of paths) {
      requireSafe(other !== key && !other.startsWith(key + sep) && !key.startsWith(other + sep));
    }
    paths.add(key);
  }
  add(backupFiles(home).folder);
  for (const { live, staged, aside } of changes) {
    add(live);
    for (const path of [aside, staged]) {
      if (path === null) continue;
      add(path);
      // Every move is one rename, which only a single file system does whole.
      requireSafe(lstatSync(dirname(path)).dev === lstatSync(dirname(live)).dev);
    }
  }
}

function identity(path: string): string | null {
  const stat = lstatSync(path, { bigint: true, throwIfNoEntry: false });
  if (!stat) return null;
  requireSafe(stat.ino !== 0n && (stat.isDirectory() || (stat.isFile() && stat.nlink === 1n)));
  return `${stat.isDirectory() ? "d" : "f"}:${stat.dev}:${stat.ino}:${stat.birthtimeNs}`;
}

interface Move {
  from: string;
  to: string;
  id: string;
}

function moves(change: Journal["changes"][number]): Move[] {
  const { live, staged, aside, original, incoming } = change;
  requireSafe((staged === null) === (incoming === null));
  requireSafe(!original || !incoming || original[0] === incoming[0]);
  const list: Move[] = [];
  if (original) list.push({ from: live, to: aside, id: original });
  if (incoming && staged) list.push({ from: staged, to: live, id: incoming });
  for (const { name, id } of change.retained) {
    requireSafe(
      !!staged &&
        original?.startsWith("d:") === true &&
        incoming?.startsWith("d:") === true &&
        id.startsWith("d:"),
    );
    list.push({ from: join(aside, name), to: join(live, name), id });
  }
  return list;
}

/** A crash in either direction leaves a prefix of exactly the same ordered renames. */
function completed(journal: Journal): Move[] {
  validatePaths(journal.home, journal.changes);
  const locations = new Map<string, string>();
  for (const { live, aside, staged } of journal.changes) {
    for (const path of [live, aside, staged]) {
      if (path === null) continue;
      const id = identity(path);
      if (!id) continue;
      requireSafe(!locations.has(id));
      locations.set(id, path);
    }
  }
  // A retained child follows its parent into the aside before it moves to the new home.
  for (const { live, aside, retained, original, incoming } of journal.changes) {
    for (const { name, id } of retained) {
      const old = original && locations.get(original);
      const next = incoming && locations.get(incoming);
      requireSafe(!!old && !!next && !locations.has(id));
      if (!old || !next) throw new Error("Missing runtime parent");
      const source = identity(join(old, name));
      const target = identity(join(next, name));
      requireSafe(
        (source === id && target === null) ||
          (source === null && target === id && next === live && old === aside),
      );
      locations.set(id, join(source ? aside : live, name));
    }
  }
  const done: Move[] = [];
  let pending = false;
  for (const move of journal.changes.flatMap(moves)) {
    const path = locations.get(move.id);
    if (path === move.from) pending = true;
    else {
      requireSafe(!pending && path === move.to);
      done.push(move);
    }
    locations.delete(move.id);
  }
  requireSafe(locations.size === 0);
  return done;
}

function syncDirectory(path: string) {
  if (process.platform === "win32") return;
  const fd = openSync(path, "r");
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

function move(from: string, to: string, id: string) {
  directory(dirname(from));
  directory(dirname(to));
  requireSafe(identity(from) === id && identity(to) === null);
  renameSync(from, to);
  syncDirectory(dirname(to));
  if (dirname(from) !== dirname(to)) syncDirectory(dirname(from));
}

function checkOwner(path: string, forbidden = 0o077) {
  const stat = lstatSync(path);
  if (process.platform !== "win32") {
    requireSafe(stat.uid === process.getuid?.() && (stat.mode & forbidden) === 0);
  }
}

/** Retire the entire journal atomically, even if the installer dies before cleanup. */
function finish(folder: string, name: string, journal: Journal, commit: boolean) {
  directory(folder);
  checkOwner(folder);
  requireSafe(readdirSync(folder).length === 1);
  const file = join(folder, name);
  checkOwner(file);
  const id = identity(file);
  requireSafe(id !== null && readFileSync(file, "utf8") === JSON.stringify(journal));
  const done = completed(journal);
  if (commit) requireSafe(done.length === journal.changes.flatMap(moves).length);
  else {
    for (const { from, to, id } of done.reverse()) move(to, from, id);
  }
  requireSafe(identity(file) === id && readdirSync(folder).length === 1);
  const retired = join(dirname(folder), `.retired-${name}`);
  requireSafe(!lstatSync(retired, { throwIfNoEntry: false }));
  renameSync(folder, retired);
  syncDirectory(dirname(folder));
  unlinkSync(join(retired, name));
  rmdirSync(retired);
}

/** Whether a switch began that neither its commit nor a rollback closed. */
export const switchOpen = (home: string): boolean => existsSync(journalFolder(home));

/** Run before opening any company database or starting a gateway. */
export function recoverSwitch(home: string, commit = false): void {
  if (!lstatSync(home, { throwIfNoEntry: false })) return;
  const folder = journalFolder(home);
  if (!lstatSync(folder, { throwIfNoEntry: false })) return;
  directory(folder);
  checkOwner(dirname(folder), 0o022);
  checkOwner(folder);
  const files = readdirSync(folder);
  const [name] = files;
  if (files.length !== 1 || !name) throw new Error("Invalid restore journal");
  const [, owner] = /^([1-9]\d*(?:\.\d+)?)-[a-f0-9-]{36}\.json$/.exec(name) ?? [];
  if (!owner || Number.parseInt(owner) > 0x7fffffff) throw new Error("Invalid restore owner");
  const file = join(folder, name);
  checkOwner(file);
  requireSafe(identity(file)?.startsWith("f:") === true);
  const journal = journalSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  requireSafe(journal.home === home);
  if (markAlive(owner)) throw new BackupError("busy", "A generation switch is running");
  completed(journal);
  // Only one startup can claim this exact dead owner's file. A later startup can
  // repeat the claim if this process itself dies in the middle of rollback.
  const mine = `${processMark()}-${randomUUID()}.json`;
  renameSync(file, join(folder, mine));
  finish(folder, mine, journal, commit);
}

/** The server and gateways remain stopped until either rollback or commit returns. */
export function switchGeneration(
  home: string,
  changes: readonly Change[],
  after?: (index: number) => void,
): { rollback: () => void; commit: () => void } {
  recoverSwitch(home);
  const folder = journalFolder(home);
  validatePaths(home, changes);
  const journal = journalSchema.parse({
    home,
    changes: changes.map(({ live, staged, aside, retainRuntime }) => ({
      live,
      staged,
      aside,
      original: identity(live),
      incoming: staged === null ? null : identity(staged),
      retained: retainRuntime
        ? ["hermes-agent", "installs"].flatMap((name) => {
            const id = identity(join(live, name));
            return id ? [{ id, name }] : [];
          })
        : [],
    })),
  });
  requireSafe(completed(journal).length === 0);
  const parent = dirname(folder);
  mkdirSync(parent, { recursive: true, mode: 0o700 });
  directory(parent);
  checkOwner(parent, 0o022);
  const temporary = mkdtempSync(join(parent, ".switch-"));
  const name = `${processMark()}-${randomUUID()}.json`;
  writeFileSync(join(temporary, name), JSON.stringify(journal), {
    flag: "wx",
    mode: 0o600,
    flush: true,
  });
  syncDirectory(temporary);
  // A nonempty directory cannot replace another nonempty directory by rename.
  renameSync(temporary, folder);
  const rollback = () => finish(folder, name, journal, false);
  try {
    syncDirectory(parent);
    for (const [index, change] of journal.changes.entries()) {
      for (const { from, to, id } of moves(change)) move(from, to, id);
      after?.(index);
    }
  } catch (error) {
    rollback();
    throw error;
  }
  return { rollback, commit: () => finish(folder, name, journal, true) };
}
