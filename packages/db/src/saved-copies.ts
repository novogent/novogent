import { existsSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";

// Apart from the migrations, so the installer and the `novogent` command read these names without
// the database client.

export const COPY_MARK = ".before-update";

/** A database a start saved before a migration changed it. */
export interface SavedCopy {
  path: string;
  /** When it was saved, as `20261226T101500Z`; empty for the one undated copy of earlier versions. */
  savedAt: string;
  /** The last migration it has: a version that ships it can open the copy. */
  lastMigration: string | null;
}

/** The databases saved beside `file` before a migration changed it, the newest first. */
export function savedCopies(file: string): SavedCopy[] {
  const folder = dirname(file);
  const start = `${basename(file)}${COPY_MARK}`;
  const found = existsSync(folder) ? readdirSync(folder) : [];
  return found
    .filter((name) => name.startsWith(start))
    .flatMap((name): (SavedCopy & { turn: number })[] => {
      const rest = name.slice(start.length);
      const path = join(folder, name);
      if (rest === "") return [{ path, savedAt: "", lastMigration: null, turn: 0 }];
      const [, savedAt, lastMigration, turn] =
        /^-(\d{8}T\d{6}Z)-(\w+)(?:\.(\d+))?$/.exec(rest) ?? [];
      if (!savedAt || !lastMigration) return [];
      return [{ path, savedAt, lastMigration, turn: Number(turn ?? 1) }];
    })
    .sort(
      (a, b) =>
        b.savedAt.localeCompare(a.savedAt) ||
        (b.lastMigration ?? "").localeCompare(a.lastMigration ?? "") ||
        b.turn - a.turn,
    )
    .map(({ path, savedAt, lastMigration }) => ({ path, savedAt, lastMigration }));
}

/** A name no saved copy has yet, so a copy never replaces another. */
export function newCopyOf(file: string, lastMigration: string): string {
  const time = new Date().toISOString().replace(/\.\d+/, "").replace(/[-:]/g, "");
  const name = `${file}${COPY_MARK}-${time}-${lastMigration.replace(/\W/g, "_")}`;
  let path = name;
  for (let turn = 2; existsSync(path); turn += 1) path = `${name}.${turn}`;
  return path;
}
