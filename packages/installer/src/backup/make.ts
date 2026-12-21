import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { backup as backupDatabase, DatabaseSync } from "node:sqlite";

import { UNBOUND_BOT } from "@novogent/db/binding-schema";
import { profileFolder } from "@novogent/hermes/install";
import { MEMORY_PROVIDER, PLUGIN } from "@novogent/hermes/plugin-links";
import { z } from "zod";

import { defaultHermesHome, inspectHome } from "../detect/hermes";
import { layoutOf, type Layout } from "../layout";
import { readEnvFile, readInstallation, type InstallState } from "../state";
import { backupHermes } from "../steps/hermes";
import { dumpHoncho, honchoFiles, honchoInstalled, honchoRunning } from "../steps/honcho";
import { sealArchive } from "./archive";
import { BackupError } from "./errors";
import { holdRunning } from "./running";
import { BACKUP_NAME, type BackupMissing } from "./schemas";
import { backupFiles } from "./settings";

const BACKUP_FORMAT = 2;

/** What a backup holds, written first in it and beside it (without anything secret). */
export const manifestSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  createdAt: z.iso.datetime(),
  novogent: z.string(),
  hermes: z.object({
    version: z.string().nullable(),
    /** The Hermes home it was taken from, so its paths can be moved to the new one. */
    home: z.string(),
    /** The Bots whose Novogent plugin links Hermes's own backup leaves out. */
    links: z.record(z.string(), z.array(z.enum([PLUGIN, MEMORY_PROVIDER]))),
  }),
  /** The company's working folder where it was taken. */
  workspace: z.string(),
  port: z.number().int(),
  /** Whether it holds the Honcho Novogent ran for memory: its settings and database. */
  honcho: z.boolean(),
  /** The public half of the recovery key it is encrypted to. */
  recipient: z.string(),
  missing: z.array(z.enum(["memory", "hermesFiles"])),
});
export type BackupManifest = z.infer<typeof manifestSchema>;

/** The parts inside a backup, by their path in it. */
export const PARTS = {
  manifest: "manifest.json",
  hermes: "hermes.zip",
  novogent: "novogent",
  database: "novogent/novogent.db",
  secret: "novogent/secret",
  ownerCode: "novogent/owner-code",
  tunnel: "novogent/tunnel",
  honcho: "honcho",
  honchoEnv: "honcho/honcho.env",
  honchoDump: "honcho/honcho.dump",
} as const;

export const isBackupName = (name: string): boolean => BACKUP_NAME.test(name);

/**
 * When a backup was made, read from its name on this computer's clock: what a backup without its
 * summary beside it (one in S3 storage, a file copied by hand) is listed by. Null for another name.
 */
export function backupTimeOf(name: string): Date | null {
  const stamp = BACKUP_NAME.exec(name)?.[1];
  const parts = stamp && /^(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(\d{2})$/.exec(stamp);
  if (!parts) return null;
  const [year = 0, month = 1, day = 1, hour = 0, minute = 0, second = 0] = parts
    .slice(1)
    .map(Number);
  const made = new Date(year, month - 1, day, hour, minute, second);
  return Number.isNaN(made.getTime()) ? null : made;
}

function backupName(now: Date, label?: "before-restore"): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `novogent-backup-${day}-${time}${label ? `-${label}` : ""}.age`;
}

export type BackupStep = "hermes" | "database" | "memory" | "archive" | "folder" | "s3";

export interface MadeBackup {
  /** The backup's path, in the installation's `backups/`. */
  file: string;
  name: string;
  size: number;
  manifest: BackupManifest;
}

/**
 * Whether `home` holds an installation `novogent onboard` made, which backups need: a container's
 * server has an installation folder but no installation, and the platform backs its volume up.
 */
export const canBackUp = (home: string): boolean => readInstallation(layoutOf(home)) !== null;

/** The Hermes home an installation's Bots live in. */
export const hermesHomeOf = (state: InstallState): string =>
  state.hermes.home ?? defaultHermesHome();

/**
 * The database the installation's server uses, found as `novogent serve` finds it: the process's
 * own setting, then `novogent.env`, then the file in the installation's `data/`.
 */
export function databaseOf(layout: Layout): string {
  const url = process.env.DATABASE_URL || readEnvFile(layout.env).DATABASE_URL;
  return url ? url.replace(/^file:/, "") : layout.database;
}

/**
 * The secret the server signs sessions and seals stored keys with, found as `novogent serve` finds
 * it; null when the installation has none yet.
 */
function secretOf(layout: Layout): string | null {
  const set = process.env.BETTER_AUTH_SECRET || readEnvFile(layout.env).BETTER_AUTH_SECRET;
  if (set) return set;
  return existsSync(layout.secret) ? readFileSync(layout.secret, "utf8").trim() : null;
}

/** Which Bots link Novogent's plugin and memory provider; a zip cannot hold the links. */
function pluginLinks(home: string): BackupManifest["hermes"]["links"] {
  const links: BackupManifest["hermes"]["links"] = {};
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

/** Copies Novogent's database while the server writes to it, through SQLite's own online backup. */
export async function copyDatabase(from: string, to: string): Promise<void> {
  const database = new DatabaseSync(from, { readOnly: true });
  try {
    await backupDatabase(database, to);
  } finally {
    database.close();
  }
}

/** Check the actual snapshot both before sealing it and before stopping a running installation. */
export function requireCompanyDatabase(folder: string): void {
  const file = join(folder, PARTS.database);
  if (!lstatSync(join(folder, PARTS.novogent)).isDirectory() || !lstatSync(file).isFile())
    throw new Error("Missing company database");
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    if (database.prepare(UNBOUND_BOT).get())
      throw new Error("The backup contains unbound Bot references");
  } finally {
    database.close();
  }
}

export interface MakeOptions {
  /** The public half of the recovery key. */
  recipient: string;
  step?: (step: BackupStep) => void;
  /** Marks the backup a restore takes first, kept apart from the others. */
  label?: "before-restore";
  now?: Date;
}

/**
 * Backs the whole installation up into one file encrypted to the recovery key: Hermes's own backup
 * of its home, Novogent's database and secrets, the tunnel's credentials, the company's working
 * folder, and the Honcho Novogent runs for memory with its database. A part that cannot be held
 * (Honcho stopped) is named in the result rather than stopping the backup.
 */
export async function makeBackup(home: string, options: MakeOptions): Promise<MadeBackup> {
  const layout = layoutOf(home);
  const state = readInstallation(layout);
  if (!state) throw new BackupError("notInstalled", `No installation at ${home}`);
  const files = backupFiles(home);
  mkdirSync(files.folder, { recursive: true, mode: 0o700 });
  const release = holdRunning(files.running);
  const now = options.now ?? new Date();
  const name = backupName(now, options.label);
  const staging = join(files.folder, `.staging-${process.pid}-${now.getTime()}`);
  const output = join(files.folder, name);
  try {
    mkdirSync(staging, { recursive: true, mode: 0o700 });
    const missing: BackupMissing[] = [];
    const hermesHome = hermesHomeOf(state);

    options.step?.("hermes");
    const hermes = await backupHermes(state.hermes, join(staging, PARTS.hermes));
    if (hermes === "failed") throw new BackupError("hermes", "hermes backup failed");
    if (hermes === "partial") missing.push("hermesFiles");

    options.step?.("database");
    mkdirSync(join(staging, PARTS.novogent), { mode: 0o700 });
    try {
      await copyDatabase(databaseOf(layout), join(staging, PARTS.database));
      requireCompanyDatabase(staging);
      const secret = secretOf(layout);
      if (!secret) throw new Error("the installation has no secret");
      writeFileSync(join(staging, PARTS.secret), secret, { mode: 0o600 });
      if (existsSync(layout.ownerCode)) cpSync(layout.ownerCode, join(staging, PARTS.ownerCode));
      if (existsSync(layout.tunnel))
        cpSync(layout.tunnel, join(staging, PARTS.tunnel), { recursive: true });
    } catch (error) {
      throw new BackupError("database", `Novogent's database and secret: ${String(error)}`);
    }

    let honcho = false;
    if (honchoInstalled(home)) {
      options.step?.("memory");
      mkdirSync(join(staging, PARTS.honcho), { mode: 0o700 });
      cpSync(honchoFiles(home).env, join(staging, PARTS.honchoEnv));
      try {
        if (!(await honchoRunning(home))) throw new Error("Honcho is not running");
        await dumpHoncho(home, join(staging, PARTS.honchoDump));
        honcho = true;
      } catch {
        missing.push("memory");
      }
    }

    const manifest: BackupManifest = {
      format: BACKUP_FORMAT,
      createdAt: now.toISOString(),
      novogent: state.version,
      hermes: { version: state.hermes.version, home: hermesHome, links: pluginLinks(hermesHome) },
      workspace: state.workspace,
      port: state.port,
      honcho,
      recipient: options.recipient,
      missing,
    };
    writeFileSync(join(staging, PARTS.manifest), JSON.stringify(manifest, null, 2), {
      mode: 0o600,
    });

    options.step?.("archive");
    const entries = readdirSync(staging).filter((entry) => entry !== PARTS.manifest);
    try {
      await sealArchive({
        staging,
        entries: [PARTS.manifest, ...entries],
        workspace: existsSync(state.workspace) ? state.workspace : null,
        recipient: options.recipient,
        output: `${output}.part`,
      });
      renameSync(`${output}.part`, output);
    } catch (error) {
      rmSync(`${output}.part`, { force: true });
      throw new BackupError("archive", `Writing the backup: ${String(error)}`);
    }
    // Beside it, what it holds, for the list in Settings, which cannot open the backup itself.
    writeFileSync(sidecarOf(output), JSON.stringify(manifest), { mode: 0o600 });
    return { file: output, name, size: statSync(output).size, manifest };
  } finally {
    rmSync(staging, { recursive: true, force: true });
    release();
  }
}

/** The summary file beside a backup. */
export const sidecarOf = (file: string): string => file.replace(/\.age$/, ".json");
