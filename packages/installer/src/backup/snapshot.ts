import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import {
  existsSync,
  createReadStream,
  lstatSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { lstat, mkdtemp, readdir, readlink, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, sep, join } from "node:path";
import { isDeepStrictEqual } from "node:util";

import { PROFILE_NAME, profileDirectory, type HermesHub } from "@novogent/hermes";
import { profileFolder } from "@novogent/hermes/install";
import { MEMORY_PROVIDER, PLUGIN } from "@novogent/hermes/plugin-links";
import { z } from "zod";

import { inspectHome } from "../detect/hermes";
import { backupHermes } from "../steps/hermes";
import type { HermesChoice } from "../state";
import { dumpLeavingRoom, freeBytes, openArchive, requireRoom, sealArchive } from "./archive";
import { recoveryHomeSchema, type RecoveryHome } from "./ledger";

export const linksSchema = z.record(
  z.string().regex(PROFILE_NAME),
  z.array(z.enum([PLUGIN, MEMORY_PROVIDER])),
);
export const captureRequestSchema = z.strictObject({
  generation: z.uuid(),
  company: z.uuid(),
  recipient: z.string().min(1).max(8192),
  home: recoveryHomeSchema,
});
export type CaptureRequest = z.infer<typeof captureRequestSchema>;
export const digestSchema = z.string().regex(/^[0-9a-f]{64}$/);
export const homePartSchema = z.strictObject({
  home: recoveryHomeSchema,
  digest: digestSchema.nullable(),
});
const sealedHome = z.strictObject({
  request: captureRequestSchema,
  source: z.string().min(1),
  workspace: z.string().min(1),
  links: linksSchema,
  archive: digestSchema,
  work: digestSchema,
});

export function invalidBackup(): never {
  throw new Error("The backup does not match the company recovery point");
}

/** Which Bots link Novogent's plugin and memory provider; a zip cannot hold the links. */
export function pluginLinks(home: string): z.infer<typeof linksSchema> {
  const links: z.infer<typeof linksSchema> = {};
  for (const profile of inspectHome(home).profiles) {
    const plugins = join(profileFolder({ home }, profile), "plugins");
    const held = ([PLUGIN, MEMORY_PROVIDER] as const).filter((plugin) => {
      try {
        return lstatSync(join(plugins, plugin)).isSymbolicLink();
      } catch {
        return false;
      }
    });
    if (held.length > 0) links[profile] = held;
  }
  return links;
}

export async function fileDigest(file: string) {
  if (!(await lstat(file)).isFile()) return invalidBackup();
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

// Hermes renews these in state.db every few seconds while nothing else changes.
const RENEWED_TABLES: ReadonlySet<string> = new Set([
  "gateway_heartbeats",
  "hosted_room_driver_leases",
]);

// Hermes's cron ticker also rewrites a database's file every minute without changing a row. Read
// the committed rows, including WAL writes, in a single read transaction.
function databaseDigest(path: string) {
  const db = new DatabaseSync(path, { readOnly: true });
  const digest = createHash("sha256");
  try {
    db.exec("BEGIN");
    const names = db
      .prepare("SELECT name,sql FROM sqlite_schema WHERE type='table' ORDER BY name")
      .all();
    for (const { name, sql } of names) {
      if (typeof name !== "string" || typeof sql !== "string") return invalidBackup();
      digest.update(JSON.stringify([name, sql]));
      // Virtual indexes are derived. Their backing tables are included in sqlite_schema.
      if (RENEWED_TABLES.has(name) || /^CREATE VIRTUAL TABLE/i.test(sql)) continue;
      const rows = db.prepare('SELECT * FROM "' + name.replaceAll('"', '""') + '"');
      rows.setReadBigInts(true);
      for (const row of rows.iterate()) {
        digest.update(
          JSON.stringify(row, (_key, value: unknown) =>
            typeof value === "bigint" ? { integer: value.toString() } : value,
          ),
        );
      }
    }
    return digest.digest("hex");
  } finally {
    db.close();
  }
}

/**
 * The large folders `hermes backup` leaves out: at any depth, at the top of the home or of one
 * profile, and at the top of the home alone. A name missing here only asks for more room.
 */
const NEVER_BACKED_UP = new Set(
  (
    "backups state-snapshots checkpoints browser-profiles browser-profile node_modules " +
    "__pycache__ .git .venv venv site-packages .cache"
  ).split(" "),
);
const NOT_OF_A_PROFILE = new Set("installs tools models runtimes node browser_profiles".split(" "));
const NOT_OF_THE_HOME = new Set([...NOT_OF_A_PROFILE, "hermes-agent"]);
const NONE: ReadonlySet<string> = new Set();

/**
 * Whether a restore that changes a Hermes home entry by entry leaves the top one called `name` as
 * it is: no backup holds it, or the machine and the gateway's log writer keep it for themselves.
 */
export const staysInHome = (name: string): boolean =>
  NEVER_BACKED_UP.has(name) ||
  NOT_OF_THE_HOME.has(name) ||
  ["logs", "lost+found", "portal-recovery"].includes(name);

// Hermes snapshots SQLite online. Detect cross-store writes across that window, including
// writes to a WAL. PID files, readers' shared memory, locks and logs are not durable state.
async function treeDigest(root: string, hermes: boolean, leftOut: readonly string[] = []) {
  const hash = createHash("sha256");
  async function visit(relative: string) {
    const path = join(root, relative);
    const stat = await lstat(path, { bigint: true });
    if (!hermes || !stat.isDirectory()) hash.update(JSON.stringify(relative));
    if (stat.isDirectory()) {
      for (const name of (await readdir(path)).sort()) {
        if (hermes) {
          const file = join(relative, name);
          if (
            NEVER_BACKED_UP.has(name) ||
            leftOut.includes(file) ||
            [
              "logs",
              "cache",
              "gateway.pid",
              "cron.pid",
              "gateway_state.json",
              "hermes-agent",
            ].includes(name) ||
            [
              "installs",
              "tools",
              "models",
              "runtimes",
              "node",
              "runtime",
              join("novogent", "server.json"),
              join("novogent", "api-hosts"),
              // Hermes touches it while a client is connected, and Novogent's server is one.
              join("state", "dashboard_clients.heartbeat"),
            ].includes(file) ||
            (relative.endsWith("cron") &&
              (name === "ticker_heartbeat" || name === "ticker_last_success")) ||
            name.endsWith(".lock") ||
            name.endsWith(".db-shm")
          )
            continue;
          if (name === "gateway.heartbeat" && relative.split(sep).at(-1) === "state") continue;
          // Which processes hold a session now; a turn that changes anything is in state.db.
          if (file.endsWith(join("runtime", "active_sessions.json"))) continue;
          if (name.endsWith(".db-wal") && existsSync(join(path, name.slice(0, -"-wal".length))))
            continue;
          if (
            name.endsWith(".db-wal") &&
            !lstatSync(join(root, file), { throwIfNoEntry: false })?.size
          )
            continue;
        }
        await visit(join(relative, name));
      }
    } else if (stat.isSymbolicLink()) {
      hash.update("link:" + JSON.stringify(await readlink(path)));
    } else if (stat.isFile()) {
      const written = () => `${stat.ino}:${stat.size}:${stat.ctimeNs}:`;
      if (hermes && basename(path) === "state.db") hash.update(databaseDigest(path));
      else if (hermes && path.endsWith(".db")) {
        // A plugin's file may carry the name without being a database this process can read.
        let rows: string;
        try {
          rows = databaseDigest(path);
        } catch {
          rows = written();
        }
        hash.update(rows);
      } else hash.update(hermes && !path.endsWith(".db-wal") ? written() : await fileDigest(path));
    } else if (!hermes) invalidBackup();
  }
  await visit("");
  return hash.digest("hex");
}

export const workspaceDigest = (path: string) => treeDigest(path, false);
/** `leftOut` names folders of the Hermes home, by their path in it, that are no part of Hermes. */
export async function recoveryMark(
  home: string,
  workspace: string,
  leftOut: readonly string[] = [],
) {
  const first = await treeDigest(realpathSync(home), true, leftOut);
  const second = await workspaceDigest(realpathSync(workspace));
  return createHash("sha256").update(first).update(second).digest("hex");
}

/** The bytes of the files `hermes backup` reads from a home. */
async function homeBytes(home: string): Promise<number> {
  const profiles = join(home, "profiles");
  const bytesIn = async (folder: string, leftOut: ReadonlySet<string>): Promise<number> => {
    let bytes = 0;
    // A running Hermes removes files and folders between a listing and the look at each.
    for (const entry of await readdir(folder, { withFileTypes: true }).catch(() => [])) {
      const { name } = entry;
      const path = join(folder, name);
      if (entry.isFile()) bytes += (await lstat(path).catch(() => null))?.size ?? 0;
      else if (entry.isDirectory() && !NEVER_BACKED_UP.has(name) && !leftOut.has(name))
        bytes += await bytesIn(path, folder === profiles ? NOT_OF_A_PROFILE : NONE);
    }
    return bytes;
  };
  return bytesIn(home, NOT_OF_THE_HOME);
}

/**
 * Hermes's own backup of `choice.home` into `file`, refused while the disk could not hold all it
 * reads: Hermes looks at no free space, and names no size before it is done. A disk that fills
 * while it runs ends it.
 */
export async function stageHermes(
  choice: Pick<HermesChoice, "bin" | "lockDir"> & { home: string },
  file: string,
  free = () => freeBytes(dirname(file)),
) {
  requireRoom(free() - (await homeBytes(choice.home)));
  return dumpLeavingRoom(file, free, (signal) => backupHermes(choice, file, signal));
}

function companionPaths(hub: HermesHub) {
  if (!hub.install.home || !hub.workspace) return invalidBackup();
  return { source: realpathSync(hub.install.home), workspace: realpathSync(hub.workspace) };
}

export async function companionMark(hub: HermesHub) {
  const { source, workspace } = companionPaths(hub);
  return recoveryMark(source, workspace);
}

/** Match the exact active set. Rebase directory proofs only for a verified, isolated import. */
export async function directoryProofs(path: string, home: RecoveryHome, imported = false) {
  const root = realpathSync(path);
  const identity = join(root, "install_id");
  if (!lstatSync(identity).isFile() || readFileSync(identity, "utf8").trim() !== home.identity)
    invalidBackup();
  const names = inspectHome(root).profiles.sort();
  if (
    !home.bindings.length ||
    !isDeepStrictEqual(names, home.bindings.map((b) => b.profile).sort())
  )
    invalidBackup();
  const proofs = new Map<string, string>();
  for (const binding of home.bindings) {
    const dir = await profileDirectory(root, binding.profile);
    if (!dir || (!imported && dir.proof !== binding.proof)) return invalidBackup();
    proofs.set(binding.profile, dir.proof);
  }
  return proofs;
}

/** Only ciphertext can cross the peer channel. No host paths are taken from the company. */
export async function* captureCompanion(
  hub: HermesHub,
  request: CaptureRequest,
  signal: AbortSignal,
): AsyncGenerator<Buffer> {
  const { source, workspace } = companionPaths(hub);
  const { home, recipient } = captureRequestSchema.parse(request);
  if (home.primary || home.version !== hub.install.version) invalidBackup();
  signal.throwIfAborted();
  await directoryProofs(source, home);
  const staging = await mkdtemp(join(tmpdir(), "novogent-snapshot-"));
  try {
    const archive = join(staging, "hermes.zip");
    const result = await stageHermes(
      { bin: hub.install.bin, home: source, lockDir: hub.install.lockDir ?? null },
      archive,
    );
    if (result !== "complete") invalidBackup();
    signal.throwIfAborted();
    const meta = sealedHome.parse({
      request,
      source,
      workspace,
      links: pluginLinks(source),
      archive: await fileDigest(archive),
      work: await workspaceDigest(workspace),
    });
    writeFileSync(join(staging, "home.json"), JSON.stringify(meta), { mode: 0o600 });
    const output = join(staging, "home.age");
    await sealArchive({
      staging,
      entries: ["home.json", "hermes.zip"],
      workspace,
      recipient,
      output,
    });
    await directoryProofs(source, home);
    for await (const bytes of createReadStream(output, { signal })) {
      if (!Buffer.isBuffer(bytes)) return invalidBackup();
      yield bytes;
    }
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

export const companionFile = (id: string) => `machine-${z.uuid().parse(id)}.age`;

export async function openCompanion(folder: string, key: string, expected: CaptureRequest) {
  const machine = join(folder, companionFile(expected.home.id));
  const path = join(folder, expected.home.id);
  if (lstatSync(path, { throwIfNoEntry: false })) invalidBackup();
  await openArchive(machine, key, path);
  const info = join(path, "home.json");
  if (!lstatSync(info).isFile()) invalidBackup();
  const data = sealedHome.parse(JSON.parse(readFileSync(info, "utf8")));
  const archive = join(path, "hermes.zip");
  const work = join(path, "workspace");
  if (
    !isDeepStrictEqual(data.request, expected) ||
    !lstatSync(work).isDirectory() ||
    data.archive !== (await fileDigest(archive)) ||
    data.work !== (await workspaceDigest(work))
  )
    invalidBackup();
  return { data, archive, work };
}
