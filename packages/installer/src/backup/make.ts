import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { backup as backupDatabase, DatabaseSync } from "node:sqlite";

import { z } from "zod";

import { defaultHermesHome, hermesHomeRoot, hermesVersion } from "../detect/hermes";
import {
  DEFAULT_PORT,
  layoutOf,
  physicalPath,
  runningPackage,
  serviceHome,
  type Layout,
} from "../layout";
import { readEnvFile, readInstallation, type InstallState } from "../state";
import { readPackage } from "../steps/app";
import { dumpHoncho, honchoFiles, honchoInstalled, honchoRunning } from "../steps/honcho";
import { dumpLeavingRoom, freeBytes, requireRoom, sealArchive } from "./archive";
import { BackupError } from "./errors";
import { holdRunning } from "./running";
import { backupMissingSchema, BACKUP_NAME, isIncomplete, type BackupMissing } from "./schemas";
import { backupFiles } from "./settings";

import { recoveryHomeSchema, recoveryLedger } from "./ledger";
import {
  companionFile,
  digestSchema,
  directoryProofs,
  fileDigest,
  homePartSchema,
  invalidBackup,
  linksSchema,
  pluginLinks,
  recoveryMark,
  stageHermes,
  workspaceDigest,
  type CaptureRequest,
} from "./snapshot";

const BACKUP_FORMAT = 3;

/** A path that stays inside the folder it is read against. */
const nestedPathSchema = z
  .string()
  .min(1)
  .refine(
    (path) => !isAbsolute(path) && !path.split(/[\\/]/).some((part) => /^\.{0,2}$/.test(part)),
  );

/** Only the encrypted manifest carries machine identities and original paths. */
export const manifestSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  generation: z.uuid(),
  primary: recoveryHomeSchema.nullable(),
  machines: z.array(homePartSchema),
  integrity: z.strictObject({
    hermes: digestSchema,
    database: digestSchema,
    secret: digestSchema,
    workspace: digestSchema.nullable(),
    memory: digestSchema.nullable(),
    tunnel: digestSchema.nullable(),
  }),
  createdAt: z.iso.datetime(),
  novogent: z.string(),
  hermes: z.object({
    version: z.string().nullable(),
    /** The Hermes home it was taken from, so its paths can be moved to the new one. */
    home: z.string(),
    /** The Bots whose Novogent plugin links Hermes's own backup leaves out. */
    links: linksSchema,
    /** Folders inside that home that are no part of Hermes (`nestedFolders`). */
    nested: z.array(nestedPathSchema).default([]),
  }),
  /** The company's working folder where it was taken. */
  workspace: z.string(),
  port: z.number().int(),
  /** Whether it holds the Honcho Novogent ran for memory: its settings and database. */
  honcho: z.boolean(),
  /** The public half of the recovery key it is encrypted to. */
  recipient: z.string(),
  missing: z.array(backupMissingSchema),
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

function backupName(now: Date, partial: boolean, label?: "before-restore"): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `novogent-backup-${day}-${time}${partial ? "-partial" : ""}${label ? `-${label}` : ""}.age`;
}

export type BackupStep = "hermes" | "database" | "memory" | "archive" | "folder" | "s3";

export interface MadeBackup {
  /** The backup's path, in the installation's `backups/`. */
  file: string;
  name: string;
  size: number;
  manifest: BackupManifest;
}

/** What a backup and a restore need to know of the Novogent they work on. */
export interface RecoveryState extends Pick<
  InstallState,
  "version" | "port" | "workspace" | "service" | "gatewayService" | "hermes"
> {
  /** `novogent onboard` made it; without that the server's own environment describes it (an image). */
  installed: boolean;
}

/** Whether `home` holds a Novogent whose data can be found, which backups and restores need. */
export const canBackUp = (home: string): boolean => recoveryState(layoutOf(home)) !== null;

/** The Hermes home an installation's Bots live in. */
export const hermesHomeOf = (state: Pick<RecoveryState, "hermes">): string =>
  state.hermes.home ?? defaultHermesHome();

/** The Hermes version a state's Bots run on: recorded by the installer, else asked of Hermes. */
export const hermesVersionOf = async (state: RecoveryState): Promise<string | null> =>
  state.installed ? state.hermes.version : hermesVersion(state.hermes);

/** Only the first workspace takes overrides from the service environment. */
function recoveryEnv(layout: Layout) {
  return serviceHome(layout.home) === layout.home
    ? { ...readEnvFile(layout.env), ...process.env }
    : {};
}

/**
 * A Novogent no installer recorded, read from the environment `novogent serve` runs with, with that
 * command's defaults. Null unless the environment names this very home and its Hermes home, so no
 * other folder is ever taken for a company's.
 */
function describedByEnvironment(layout: Layout): RecoveryState | null {
  const env = recoveryEnv(layout);
  const hermesHome = hermesHomeRoot(env);
  if (
    existsSync(layout.state) ||
    !process.env.NOVOGENT_HOME ||
    resolve(process.env.NOVOGENT_HOME) !== layout.home ||
    !hermesHome
  )
    return null;
  const program = runningPackage();
  return {
    installed: false,
    version: program ? readPackage(program).version : "source",
    port: Number(env.PORT || DEFAULT_PORT),
    workspace: env.NOVOGENT_WORKSPACE || join(layout.home, "workspace"),
    service: "none",
    gatewayService: false,
    hermes: {
      mode: "existing",
      bin: env.HERMES_BIN || "hermes",
      agentDir: env.HERMES_AGENT_DIR || "",
      home: hermesHome,
      lockDir: env.HERMES_GATEWAY_LOCK_DIR || null,
      version: null,
    },
  };
}

/** Use the same effective data paths for capture, validation, gateway control and cutover. */
export function recoveryState(layout: Layout): RecoveryState | null {
  const state = readInstallation(layout);
  if (!state) return describedByEnvironment(layout);
  const env = recoveryEnv(layout);
  return {
    ...state,
    installed: true,
    workspace: env.NOVOGENT_WORKSPACE || state.workspace,
    hermes: {
      ...state.hermes,
      home: env.HERMES_HOME || state.hermes.home,
      bin: env.HERMES_BIN || state.hermes.bin,
      agentDir: env.HERMES_AGENT_DIR || state.hermes.agentDir,
      lockDir: env.HERMES_GATEWAY_LOCK_DIR || state.hermes.lockDir,
    },
  };
}

/**
 * The database the installation's server uses, found as `novogent serve` finds it: the process's
 * own setting, then `novogent.env`, then the file in the installation's `data/`.
 */
export function databaseOf(layout: Layout): string {
  const url = recoveryEnv(layout).DATABASE_URL;
  return url ? url.replace(/^file:/, "") : layout.database;
}

/**
 * The secret the server signs sessions and seals stored keys with, found as `novogent serve` finds
 * it; null when the installation has none yet.
 */
function secretOf(layout: Layout): string | null {
  const set = recoveryEnv(layout).BETTER_AUTH_SECRET;
  if (set) return set;
  return existsSync(layout.secret) ? readFileSync(layout.secret, "utf8").trim() : null;
}

/**
 * Novogent's own folder and the working folder where they lie inside the Hermes home, by their path
 * in it. An image keeps all three in one volume; Hermes's backup then holds both a second time,
 * which a restore throws away for the parts the backup keeps of them itself.
 */
export function nestedFolders(hermesHome: string, folders: readonly string[]): string[] {
  const root = physicalPath(hermesHome);
  return folders
    .map((folder) => relative(root, physicalPath(folder)))
    .filter((path) => nestedPathSchema.safeParse(path).success);
}

/** Whether this company's memory is on a service it does not run here, read from its database. */
function memoryElsewhere(databaseFile: string): boolean {
  const database = new DatabaseSync(databaseFile, { readOnly: true });
  try {
    return database.prepare("SELECT 1 FROM memory_service WHERE enabled = 1").get() !== undefined;
  } finally {
    database.close();
  }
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

export interface BackupPeer {
  capture(request: CaptureRequest, file: string, signal: AbortSignal): Promise<void>;
  recoveryMark(signal: AbortSignal): Promise<string>;
}
export type FindPeer = (id: string) => BackupPeer | undefined;

export const backupSummarySchema = manifestSchema.pick({
  format: true,
  createdAt: true,
  novogent: true,
  honcho: true,
  missing: true,
});

export async function integrityOf(folder: string, workspace: string | null, honcho: boolean) {
  const part = (name: string) => join(folder, name);
  return {
    hermes: await fileDigest(part(PARTS.hermes)),
    database: await fileDigest(part(PARTS.database)),
    secret: await fileDigest(part(PARTS.secret)),
    workspace: workspace ? await workspaceDigest(workspace) : null,
    memory: honcho ? await workspaceDigest(part(PARTS.honcho)) : null,
    tunnel: existsSync(part(PARTS.tunnel)) ? await workspaceDigest(part(PARTS.tunnel)) : null,
  };
}

export interface MakeOptions {
  peer?: FindPeer;
  /** The public half of the recovery key. */
  recipient: string;
  step?: (step: BackupStep) => void;
  /** Marks the backup a restore takes first, kept apart from the others. */
  label?: "before-restore";
  now?: Date;
  /** The free bytes of the backups' disk (a test names its own). */
  free?: () => number;
}

/** What a copy of a SQLite database can take: the file and the writes not yet folded into it. */
export const databaseBytes = (file: string) =>
  [file, `${file}-wal`].reduce(
    (bytes, part) => bytes + (statSync(part, { throwIfNoEntry: false })?.size ?? 0),
    0,
  );

/** How often a backup starts over when Hermes writes something while it is made. */
const TRIES = 3;

/**
 * Makes a backup of one moment. A write in Hermes meanwhile would leave parts that do not match, so
 * the backup starts over, and `changed` is thrown when no try found Hermes quiet.
 */
export async function makeBackup(home: string, options: MakeOptions): Promise<MadeBackup> {
  for (let left = TRIES - 1; ; left -= 1) {
    try {
      return await makeOnce(home, options);
    } catch (error) {
      if (!left || !(error instanceof BackupError && error.problem === "changed")) throw error;
    }
  }
}

/**
 * Backs the whole installation up into one file encrypted to the recovery key: Hermes's own backup
 * of its home, Novogent's database and secrets, the tunnel's credentials, the company's working
 * folder, and the Honcho Novogent runs for memory with its database. A part that cannot be held
 * (Honcho stopped) is named in the result rather than stopping the backup. A disk without room for
 * the next part stops it before that part is written, and one that fills during a dump ends the dump.
 */
async function makeOnce(home: string, options: MakeOptions): Promise<MadeBackup> {
  const layout = layoutOf(home);
  const state = recoveryState(layout);
  if (!state) throw new BackupError("notInstalled", `No installation at ${home}`);
  const files = backupFiles(home);
  mkdirSync(files.folder, { recursive: true, mode: 0o700 });
  const release = holdRunning(files.running);
  const now = options.now ?? new Date();
  const staging = join(files.folder, `.staging-${process.pid}-${now.getTime()}`);
  const { free = () => freeBytes(files.folder) } = options;
  try {
    mkdirSync(staging, { recursive: true, mode: 0o700 });
    const missing: BackupMissing[] = [];
    const hermesHome = hermesHomeOf(state);
    const choice = { ...state.hermes, home: hermesHome };
    const source = state.workspace;
    if (!existsSync(source)) throw new BackupError("archive", "The working folder is unavailable");
    const workspace = realpathSync(source);
    const nested = nestedFolders(hermesHome, [home, workspace]);
    const generation = randomUUID();
    options.step?.("database");
    let registry: ReturnType<typeof recoveryLedger>;
    try {
      registry = recoveryLedger(databaseOf(layout));
    } catch {
      throw new BackupError("database", "The company registry is inconsistent");
    }
    options.step?.("hermes");
    const primary = registry.find((h) => h.primary) ?? null;
    if (primary) await directoryProofs(hermesHome, primary);
    const before = await recoveryMark(hermesHome, workspace, nested);
    const machines: BackupManifest["machines"] = [];
    const checkpoints: Array<() => Promise<void>> = [];
    for (const machine of registry) {
      if (machine.primary) continue;
      const item: BackupManifest["machines"][number] = { home: machine, digest: null };
      machines.push(item);
      const peer = options.peer?.(machine.id);
      if (!peer || !primary || !machine.version || !machine.bindings.length) continue;
      const file = join(staging, companionFile(machine.id));
      try {
        const mark = await peer.recoveryMark(AbortSignal.timeout(120_000));
        await peer.capture(
          { company: primary.id, generation, recipient: options.recipient, home: machine },
          file,
          AbortSignal.timeout(60 * 60_000),
        );
        item.digest = await fileDigest(file);
        checkpoints.push(async () => {
          const now = await peer.recoveryMark(AbortSignal.timeout(120_000)).catch(() => null);
          if (now === mark && options.peer?.(machine.id) === peer) return;
          item.digest = null;
          rmSync(file, { force: true });
        });
      } catch {
        rmSync(file, { force: true });
      }
    }

    const hermes = await stageHermes(choice, join(staging, PARTS.hermes), free);
    if (hermes === "failed") throw new BackupError("hermes", "hermes backup failed");
    if (hermes === "partial") missing.push("hermesFiles");

    options.step?.("database");
    mkdirSync(join(staging, PARTS.novogent), { mode: 0o700 });
    requireRoom(free() - databaseBytes(databaseOf(layout)));
    try {
      await copyDatabase(databaseOf(layout), join(staging, PARTS.database));
      if (!isDeepStrictEqual(registry, recoveryLedger(join(staging, PARTS.database))))
        invalidBackup();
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
      requireRoom(free());
      try {
        if (!(await honchoRunning(home))) throw new Error("Honcho is not running");
        const dump = join(staging, PARTS.honchoDump);
        await dumpLeavingRoom(dump, free, (signal) => dumpHoncho(home, dump, signal));
        honcho = true;
      } catch (error) {
        if (error instanceof BackupError) throw error;
        missing.push("memory");
      }
    } else if (memoryElsewhere(join(staging, PARTS.database))) missing.push("memoryElsewhere");

    // A machine that changed since its part was taken loses only that part, never the company's.
    for (const verify of checkpoints) await verify();
    if (machines.some((machine) => !machine.digest)) missing.unshift("machines");
    if (before !== (await recoveryMark(hermesHome, workspace, nested)))
      throw new BackupError("changed", "Hermes changed while creating the recovery point");
    if (primary) await directoryProofs(hermesHome, primary);
    const manifest: BackupManifest = {
      generation,
      primary,
      machines,
      integrity: await integrityOf(staging, workspace, honcho),
      format: BACKUP_FORMAT,
      createdAt: now.toISOString(),
      novogent: state.version,
      hermes: {
        version: await hermesVersionOf(state),
        home: hermesHome,
        links: pluginLinks(hermesHome),
        nested,
      },
      workspace: source,
      port: state.port,
      honcho,
      recipient: options.recipient,
      missing,
    };
    writeFileSync(join(staging, PARTS.manifest), JSON.stringify(manifest, null, 2), {
      mode: 0o600,
    });

    const partial = isIncomplete(missing);
    let stamp = now;
    while (existsSync(join(files.folder, backupName(stamp, partial, options.label))))
      stamp = new Date(stamp.getTime() + 1000);
    const name = backupName(stamp, partial, options.label);
    const output = join(files.folder, name);
    options.step?.("archive");
    const entries = readdirSync(staging).filter((entry) => entry !== PARTS.manifest);
    try {
      await sealArchive({
        staging,
        entries: [PARTS.manifest, ...entries],
        workspace,
        recipient: options.recipient,
        output: `${output}.part`,
        free,
      });
      if (manifest.integrity.workspace !== (await workspaceDigest(workspace)))
        throw new BackupError("changed", "The working folder changed while it was packed");
      if (existsSync(output)) throw new Error("A backup already exists at this time");
      renameSync(`${output}.part`, output);
    } catch (error) {
      rmSync(`${output}.part`, { force: true });
      if (error instanceof BackupError && error.problem === "changed") throw error;
      throw new BackupError("archive", `Writing the backup: ${String(error)}`);
    }
    // Beside it, what it holds, for the list in Settings, which cannot open the backup itself.
    writeFileSync(sidecarOf(output), JSON.stringify(backupSummarySchema.parse(manifest)), {
      mode: 0o600,
    });
    return { file: output, name, size: statSync(output).size, manifest };
  } finally {
    rmSync(staging, { recursive: true, force: true });
    release();
  }
}

/** The summary file beside a backup. */
export const sidecarOf = (file: string): string => file.replace(/\.age$/, ".json");
