import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as sleep } from "node:timers/promises";

import { savedCopies } from "@novogent/db/saved-copies";
import { StartRefused } from "@novogent/db/start-refused";

import { inContainer } from "./detect/system";
import { physicalPath, serviceHome } from "./layout";
import { writeAtomic } from "./state";
import { readWorkspaces } from "./workspaces";

export { isStartRefused } from "@novogent/db/start-refused";

// What keeps a company from being replaced by an empty one, or opened by two servers at once.

/** Set to `yes`, lets a server start a new company where an earlier one's data is missing. */
export const START_NEW = "NOVOGENT_START_NEW";

const words = (error: unknown) => (error instanceof Error ? error.message : String(error));

const startedMark = (home: string) => join(home, "company-started");

/** Notes in the installation folder that the company has an account, so it never restarts empty. */
export function markCompanyStarted(home: string): void {
  const file = startedMark(home);
  if (!existsSync(file)) writeAtomic(file, `${new Date().toISOString()}\n`, 0o600);
}

/** The file of a `file:` database address; null for a database on another machine. */
const databaseFile = (url: string): string | null =>
  url.startsWith("file:") ? url.replace(/^file:(?:\/\/(?=\/))?/, "") : null;

type Accounts = { some: true } | { some: false; why: string };

/** Whether the database at `file` has an account. Call it before the server opens that file. */
function accountsIn(file: string, readOnly: boolean): Accounts {
  if (!existsSync(file)) return { some: false, why: "it does not exist" };
  try {
    const database = new DatabaseSync(file, { readOnly, timeout: 5_000 });
    try {
      const table = database
        .prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'user'")
        .get();
      if (table && database.prepare('SELECT 1 FROM "user" LIMIT 1').get()) return { some: true };
      return { some: false, why: "it has no account in it" };
    } finally {
      database.close();
    }
  } catch (error) {
    return { some: false, why: `it cannot be read (${words(error)})` };
  }
}

/** The databases kept before an update: beside the database, and by the installer in `updates/`. */
function keptDatabases(home: string, database: string): string[] {
  const updates = join(home, "updates");
  const folders = existsSync(updates) ? readdirSync(updates) : [];
  return [
    ...savedCopies(database).map(({ path }) => path),
    ...folders.map((name) => join(updates, name, "novogent.db")).filter((file) => existsSync(file)),
  ];
}

/** Only a signed-in owner makes another workspace, so one shows that the company had an account. */
function hasWorkspaces(home: string): boolean {
  try {
    return readWorkspaces(home, 0).length > 0;
  } catch {
    return false;
  }
}

/** What may come from an earlier company, or from a Hermes or a start that never had one. */
function uncertainTraces(home: string, hermesRoot: string | undefined): string[] {
  const traces = [join(home, "backup.json"), join(home, "backups")];
  if (hermesRoot) traces.push(join(hermesRoot, "novogent"));
  return traces.filter((path) => {
    try {
      return readdirSync(path).length > 0;
    } catch {
      return existsSync(path);
    }
  });
}

interface CompanyData {
  home: string;
  /** The server's `DATABASE_URL`. */
  url: string;
  /** The Hermes home, whose shared company folder may tell of an earlier company. */
  hermesRoot?: string;
  /** The value of `NOVOGENT_START_NEW`. */
  startNew?: string | undefined;
}

/**
 * Refuses a start that would make an empty company where this installation already had one. An
 * account seen by an earlier start, one in a kept database or another workspace proves that; a first
 * start that stopped half way leaves none of them. Weaker traces only give lines for the log. Call
 * it before anything opens or creates the database.
 */
export function requireCompanyData(data: CompanyData): string[] {
  const { home } = data;
  const file = databaseFile(data.url);
  if (!file) return [];
  const startNew = data.startNew === "yes";
  const now = accountsIn(file, false);
  if (now.some)
    return startNew
      ? [`${START_NEW} is still set. Remove it: it turns off the check that the data is there.`]
      : [];
  const kept = keptDatabases(home, file).filter((copy) => accountsIn(copy, true).some);
  if (!existsSync(startedMark(home)) && kept.length === 0 && !hasWorkspaces(home)) {
    const traces = uncertainTraces(home, data.hermesRoot);
    if (traces.length === 0) return [];
    return [
      `This start makes a new company, because no database with an account is at ${file}. If you already had a company here, stop Novogent and look for its data. These may come from it: ${traces.join(", ")}`,
    ];
  }
  if (startNew) return [`${START_NEW} is set, so this start makes a new company.`];
  throw new StartRefused(
    [
      "Novogent did not start, because the company's data is missing. Nothing was changed.",
      `This installation already had a company. Its database belongs at ${file}, but ${now.why}.`,
      "What to do:",
      "- If you moved or renamed a folder, a volume or a storage, or changed DATABASE_URL, connect the old one again and start Novogent.",
      "- Otherwise put the data back from your last backup.",
      ...(kept.length > 0
        ? [
            "- These copies of the database were kept before an update. With Novogent stopped, copy the newest one to the place above:",
            ...kept.map((copy) => `    ${copy}`),
          ]
        : []),
      `- To start a new, empty company here on purpose, set ${START_NEW}=yes, create the owner's account, then remove it again.`,
    ].join("\n"),
  );
}

// Kept for the life of the process: a connection nobody holds would be closed and free the lock.
const held = new Set<DatabaseSync>();

const SQLITE_BUSY = 5;

const isBusy = (error: unknown) =>
  error instanceof Error &&
  "errcode" in error &&
  typeof error.errcode === "number" &&
  (error.errcode & 0xff) === SQLITE_BUSY;

/**
 * Holds the installation at `home` for this process, so two servers never write to one database.
 * The hold is a transaction left open on a small SQLite file: the operating system frees it when the
 * process dies, and two containers on one volume of a computer see each other's. It waits `waitMs`
 * for a server that is stopping, then refuses. Never open that file anywhere else: closing it in
 * this process would free the lock.
 */
export async function holdInstallation(
  home: string,
  log: (line: string) => void,
  waitMs = 60_000,
): Promise<void> {
  mkdirSync(home, { recursive: true, mode: 0o700 });
  const file = join(home, "server.lock");
  const until = Date.now() + waitMs;
  let database: DatabaseSync | undefined;
  for (let told = false; ;) {
    try {
      database ??= new DatabaseSync(file, { timeout: 0 });
      database.exec("BEGIN EXCLUSIVE");
      held.add(database);
      if (process.platform !== "win32") chmodSync(file, 0o600);
      return;
    } catch (error) {
      if (!isBusy(error)) {
        log(`This disk gives no lock, so a second server is not noticed: ${words(error)}`);
        return;
      }
    }
    if (Date.now() >= until) break;
    if (!told) log("Another Novogent server uses this installation; waiting for it to stop");
    told = true;
    await sleep(Math.min(500, Math.max(1, until - Date.now())));
  }
  database?.close();
  throw new StartRefused(
    [
      `Novogent did not start, because another Novogent server is already running with the same data (${home}). Two at once would damage it.`,
      "What to do: stop the other server or container, then start this one. If the other one is the one you use, you need nothing more.",
    ].join("\n"),
  );
}

/** Where a container keeps the installation: `lost` when a new container would not have it. */
export type DataFolder = "kept" | "lost" | "unknown";

/** mountinfo writes a space, a tab, a line break and a backslash as three octal digits. */
const unescaped = (text: string) =>
  text.replace(/\\([0-7]{3})/g, (_, digits: string) => String.fromCharCode(parseInt(digits, 8)));

/** {@link DataFolder} of `path` from the text of `/proc/self/mountinfo`. */
export function dataFolderIn(mountinfo: string, path: string): DataFolder {
  let mount: { point: string; root: string; type: string } | undefined;
  for (const line of mountinfo.split("\n")) {
    const [before = "", after] = line.split(" - ");
    const [, , , root, point] = before.split(" ").map(unescaped);
    const type = after?.split(" ")[0];
    if (!root || !point || !type) continue;
    const inside = point === "/" || path === point || path.startsWith(`${point}/`);
    // A later mount on the same place covers the earlier one.
    if (inside && point.length >= (mount?.point.length ?? 0)) mount = { point, root, type };
  }
  if (!mount) return "unknown";
  // A volume nobody named has 64 hexadecimal digits for a name, and no new container finds it again.
  const unnamed = /\/volumes\/[0-9a-f]{64}\/_data(?:\/|$)/.test(mount.root);
  return mount.point === "/" || mount.type === "tmpfs" || unnamed ? "lost" : "kept";
}

/** Where this container keeps the installation at `home`; null outside a container. */
export function containerData(home: string): DataFolder | null {
  if (!inContainer()) return null;
  try {
    return dataFolderIn(readFileSync("/proc/self/mountinfo", "utf8"), physicalPath(home));
  } catch {
    return "unknown";
  }
}

/** {@link containerData} for the installation's first company; null for a workspace inside it. */
export const firstCompanyData = (home: string): DataFolder | null =>
  serviceHome(home) === home ? containerData(home) : null;

export const DATA_LOST_WARNING =
  "WARNING: the company's data is not in a named volume or a folder of the host, so it is lost when this container is replaced. Connect one at /opt/data before you use Novogent.";

/** The migrations the database at `file` has that `folder`, an earlier version's, does not ship. */
export function newerMigrations(file: string, folder: string): string[] {
  if (!existsSync(file) || !existsSync(folder)) return [];
  const database = new DatabaseSync(file, { readOnly: true, timeout: 5_000 });
  try {
    const table = database
      .prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = '__drizzle_migrations'")
      .get();
    if (!table) return [];
    const rows = database.prepare("SELECT name FROM __drizzle_migrations ORDER BY id").all();
    return rows
      .map(({ name }) => name)
      .filter((name): name is string => typeof name === "string" && name !== "")
      .filter((name) => !existsSync(join(folder, name)));
  } finally {
    database.close();
  }
}
