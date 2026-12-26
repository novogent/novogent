import { recoveryLedger, resetRestoredTrust, checkLiveTrust } from "./ledger";
import { closeEndedAccess, recordClosedSenders } from "./restored-access";
import { closeEndedSenders } from "./restored-senders";
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  readdirSync,
  readFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  statfsSync,
  symlinkSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { basename, dirname, join, isAbsolute, relative, sep } from "node:path";

import { profileDirectory } from "@novogent/hermes";
import { PLUGIN, linkPlugin } from "@novogent/hermes/plugin-links";

import { newerMigrations } from "../company-data";
import { layoutOf, packageOf, type Layout } from "../layout";
import { parseEnv, type HermesChoice, writeAtomic } from "../state";
import { importHermes } from "../steps/hermes";
import { prepareHonchoRestore, recoverHonchoRestore, type HonchoProblem } from "../steps/honcho";
import { openArchive, WORKSPACE_ENTRY } from "./archive";
import { BackupError } from "./errors";
import { isRecoveryKey, keyIsWhole, recoveryKeyIn, recoveryRecipient } from "./keys";
import {
  databaseOf,
  recoveryState,
  hermesHomeOf,
  hermesVersionOf,
  manifestSchema,
  integrityOf,
  nestedFolders,
  PARTS,
  type BackupManifest,
  type RecoveryState,
} from "./make";
import { isIncomplete } from "./schemas";
import {
  companionFile,
  directoryProofs,
  fileDigest,
  invalidBackup,
  openCompanion,
  staysInHome,
} from "./snapshot";
import { recoverSwitch, switchGeneration, switchOpen } from "./switch";
import { holdRunning } from "./running";
import { backupFiles } from "./settings";

export interface OpenedBackup {
  /** Where it was opened, inside the installation's `backups/`; the restore removes it. */
  folder: string;
  manifest: BackupManifest;
  /** The one machine's part it was opened for; a company's own restore leaves them all sealed. */
  machine: Awaited<ReturnType<typeof openCompanion>> | null;
}

/**
 * Opens a backup with the recovery key (the key alone or the key file Settings saves), to read what
 * it holds before putting it in place. `only` names the enrolled machine whose part is wanted: that
 * machine wrote it, so no other restore opens it, and bad bytes in one never cost the company its own.
 */
export async function openBackup(
  home: string,
  file: string,
  keyText: string,
  only?: string,
): Promise<OpenedBackup> {
  const key = recoveryKeyIn(keyText);
  if (!isRecoveryKey(key) || !(await keyIsWhole(key)))
    throw new BackupError("wrongKey", "Not a recovery key");
  const folder = join(backupFiles(home).folder, `.restore-${randomUUID()}`);
  try {
    await openArchive(file, key, folder);
  } catch (error) {
    rmSync(folder, { recursive: true, force: true });
    const message = String(error);
    if (/identit|no matching|could not decrypt|incorrect/i.test(message))
      throw new BackupError("wrongKey", "The recovery key does not open this backup");
    throw new BackupError("notABackup", `Not a backup Novogent can open: ${message}`);
  }
  try {
    if (!lstatSync(join(folder, PARTS.manifest)).isFile()) invalidBackup();
    const manifest = manifestSchema.parse(
      JSON.parse(readFileSync(join(folder, PARTS.manifest), "utf8")),
    );
    if ((await recoveryRecipient(key)) !== manifest.recipient) invalidBackup();
    await verifySet(folder, manifest, only);
    const target = only ? null : recoveryState(layoutOf(home));
    if (!only && target) {
      await requireSameVersions({ folder, manifest }, target, layoutOf(home));
      requireSameAccess(databaseOf(layoutOf(home)), join(folder, PARTS.database));
      const hermesHome = hermesHomeOf(target);
      checkCapacity(
        ownVolume(home, hermesHome) ? home : dirname(hermesHome),
        join(folder, PARTS.hermes),
      );
      checkCapacity(dirname(databaseOf(layoutOf(home))), join(folder, PARTS.database));
    }
    if (!only) return { folder, manifest, machine: null };
    const entry = manifest.machines.find(({ home: machine }) => machine.id === only);
    if (!entry || !manifest.primary) return invalidBackup();
    const machine = await openCompanion(folder, key, {
      home: entry.home,
      company: manifest.primary.id,
      recipient: manifest.recipient,
      generation: manifest.generation,
    });
    return { folder, manifest, machine };
  } catch (error) {
    rmSync(folder, { recursive: true, force: true });
    if (
      error instanceof BackupError &&
      (error.problem === "otherVersion" || error.problem === "otherAccess")
    )
      throw error;
    throw new BackupError(
      "notABackup",
      "The backup needs a compatible manifest and company database",
    );
  }
}

/** `checkLiveTrust`, whose refusal says nothing about the backup itself. */
function requireSameAccess(live: string, saved: string): void {
  try {
    checkLiveTrust(live, saved);
  } catch {
    throw new BackupError(
      "otherAccess",
      "This Novogent has accounts or Bots with other access than the backup holds",
    );
  }
}

/** A backup goes back only under the versions that wrote it; an update comes after the restore. */
async function requireSameVersions(
  { folder, manifest }: Pick<OpenedBackup, "folder" | "manifest">,
  target: RecoveryState,
  layout: Layout,
) {
  const hermes = await hermesVersionOf(target);
  // Two builds can carry one version number; a start refuses a database with unknown migrations.
  const migrations = join(packageOf(layout), "migrations");
  const newer = newerMigrations(join(folder, PARTS.database), migrations).length > 0;
  if (manifest.novogent === target.version && manifest.hermes.version === hermes && !newer) return;
  const named = (novogent: string, version: string | null) =>
    `Novogent ${novogent} with Hermes ${version ?? "?"}`;
  throw new BackupError(
    "otherVersion",
    `The backup was made by ${named(manifest.novogent, manifest.hermes.version)}${newer ? ", a later build" : ""}. This is ${named(target.version, hermes)}.`,
  );
}

/**
 * Whether Novogent's folder lies inside the Hermes home, as an image keeps them in one volume. That
 * home is then a mount point nothing can rename, so a restore changes what is in it instead.
 */
const ownVolume = (home: string, hermesHome: string): boolean =>
  nestedFolders(hermesHome, [home]).length > 0;

/**
 * Where a restore inside one volume keeps the parts on their way in and the ones they replaced.
 * Hermes's own backup leaves every folder of this name out, so neither reaches a later backup.
 */
const HELD = "state-snapshots";
/** The Hermes home's part in there. */
const HOME_PART = "hermes-home";

/** Removes what restores inside one volume left behind; only while no switch is open. */
export const dropHeld = (home: string): void =>
  rmSync(join(home, HELD), { recursive: true, force: true });

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Moves the backup's machine paths in Hermes's settings (the working folder's skills, each Bot's
 * home) to this installation's, for a backup taken where the folders were elsewhere.
 */
export function movePaths(hermesHome: string, moves: ReadonlyArray<[from: string, to: string]>) {
  const changes = moves
    .filter(([from, to]) => from !== to)
    .toSorted(([a], [b]) => b.length - a.length)
    .map(([from, to]) => [new RegExp(`${escape(from)}(?=[/\\\\"'\\s,\\]}]|$)`, "gm"), to] as const);
  if (changes.length === 0) return;
  const profiles = join(hermesHome, "profiles");
  const files = [
    join(hermesHome, "config.yaml"),
    join(hermesHome, "novogent", "workspace.json"),
    ...(existsSync(profiles)
      ? readdirSync(profiles).map((profile) => join(profiles, profile, "config.yaml"))
      : []),
  ];
  for (const file of files) {
    if (!existsSync(file)) continue;
    const before = readFileSync(file, "utf8");
    const after = changes.reduce((text, [from, to]) => text.replace(from, () => to), before);
    if (after !== before) writeFileSync(file, after);
  }
}

function checkCapacity(parent: string, source: string) {
  const space = statfsSync(parent, { bigint: true });
  if (space.bavail * space.bsize < lstatSync(source, { bigint: true }).size) invalidBackup();
}

async function verifySet(folder: string, manifest: BackupManifest, only?: string) {
  const part = (name: string) => join(folder, name);
  if (
    !lstatSync(part(PARTS.novogent)).isDirectory() ||
    !lstatSync(part(PARTS.secret)).isFile() ||
    !readFileSync(part(PARTS.secret), "utf8").trim()
  )
    invalidBackup();
  const ledger = recoveryLedger(part(PARTS.database));
  if (
    !isDeepStrictEqual(ledger.find((home) => home.primary) ?? null, manifest.primary) ||
    !isDeepStrictEqual(
      ledger.filter((home) => !home.primary),
      manifest.machines.map((item) => item.home),
    )
  )
    invalidBackup();
  if (!only && (isIncomplete(manifest.missing) || !manifest.integrity.workspace)) invalidBackup();
  const work = part(WORKSPACE_ENTRY);
  if (existsSync(work) && !lstatSync(work).isDirectory()) invalidBackup();
  if (
    manifest.honcho &&
    ![PARTS.honchoEnv, PARTS.honchoDump].every(
      (name) => lstatSync(part(name)).isFile() && lstatSync(part(name)).size > 0,
    )
  )
    invalidBackup();
  if (
    !isDeepStrictEqual(
      manifest.integrity,
      await integrityOf(folder, existsSync(work) ? work : null, manifest.honcho),
    )
  )
    invalidBackup();
  for (const entry of manifest.machines) {
    if (only && entry.home.id !== only) continue;
    if (!entry.digest || entry.digest !== (await fileDigest(part(companionFile(entry.home.id)))))
      invalidBackup();
  }
}

export async function stageImport(
  choice: HermesChoice,
  file: string,
  staged: string,
  moves: ReadonlyArray<[string, string]>,
  nested: readonly string[] = [],
) {
  const sandbox = mkdtempSync(join(dirname(staged), ".hermes-import-"));
  try {
    mkdirSync(staged, { mode: 0o700 });
    const locks = join(sandbox, "locks");
    mkdirSync(locks, { mode: 0o700 });
    const result = await importHermes({ ...choice, home: staged, lockDir: locks }, file, sandbox);
    if (result.outcome !== "complete")
      throw new BackupError("hermes", "Hermes refused part of the backup");
    // The launcher may bootstrap a runtime inside the scratch home. Only this
    // computer's installed code may occupy these paths when the data moves.
    // `nested` is Novogent's own folder and the working folder, which the backup holds as parts.
    for (const entry of ["hermes-agent", "installs", ...nested])
      rmSync(join(staged, entry), { force: true, recursive: true });
    movePaths(staged, moves);
    // Keep the managed policy marker. Without it a disconnected gateway could start work.
    rmSync(join(staged, "novogent", "server.json"), { force: true });
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
}

export async function activateLinks(
  layout: Layout,
  home: string,
  links: BackupManifest["hermes"]["links"],
) {
  const main = join(home, "plugins", PLUGIN);
  if (links.default?.includes(PLUGIN)) {
    mkdirSync(dirname(main), { recursive: true, mode: 0o700 });
    symlinkSync(
      join(packageOf(layout), "hermes-plugin"),
      main,
      process.platform === "win32" ? "junction" : "dir",
    );
  }
  for (const [profile, plugins] of Object.entries(links))
    for (const plugin of plugins) await linkPlugin({ home }, profile, plugin);
}

export type RestoreStep = "hermes" | "database" | "workspace" | "memory";

export interface RestoreResult {
  /** Lines Hermes printed when its import left files out. */
  hermesNote: string | null;
  /** Where the working folder that was here went, when it had anything in it. */
  workspaceAside: string | null;
  /** The Honcho put back, none in the backup, or why it could not be put back. */
  memory: "restored" | "absent" | HonchoProblem;
}

/**
 * Puts an opened backup in place of this installation's data: Hermes's home through Hermes's own
 * import, Novogent's database and secret, the working folder (the one here is moved aside, never
 * deleted) and memory's Honcho. The server and the gateway must be stopped first. Everything goes in
 * with one journalled switch, so a process killed at any point leaves the old data or the new, whole.
 */
export async function restoreOpened(
  home: string,
  opened: OpenedBackup,
  options: {
    step?: (step: RestoreStep) => void;
    now?: Date;
    afterMove?: (index: number) => void;
    /** A file that goes with the same switch: the request of a restore that waited for a start. */
    waiting?: string;
    /** Told once the new data is in place and proven, before the switch is final. */
    carriedOut?: (result: RestoreResult) => void;
  } = {},
): Promise<RestoreResult> {
  const layout = layoutOf(home);
  const state = recoveryState(layout);
  if (!state) throw new BackupError("notInstalled", `No installation at ${home}`);
  const { folder, manifest } = opened;
  const part = (path: string) => join(folder, path);
  const release = holdRunning(backupFiles(home).running);
  const marker = commitPoint(home);
  const token = randomUUID();
  const changes: { live: string; staged: string | null; aside: string; retainRuntime?: boolean }[] =
    [];
  const hermesHome = hermesHomeOf(state);
  // Inside one volume the parts wait in, and leave for, a folder of Novogent's own.
  const held = ownVolume(home, hermesHome) ? join(home, HELD, `restore-${token}`) : null;
  const aside = (path: string) =>
    held ? join(held, "before", basename(path)) : `${path}-before-restore-${token}`;
  const target = (live: string, retainRuntime = false) => {
    const staged = held ? join(held, "in", basename(live)) : `${live}.import-${token}`;
    if (lstatSync(staged, { throwIfNoEntry: false })) invalidBackup();
    changes.push({ live, staged, aside: aside(live), retainRuntime });
    return staged;
  };
  const omit = (live: string) => changes.push({ live, staged: null, aside: aside(live) });
  let pending: ReturnType<typeof switchGeneration> | undefined;
  let memory: Awaited<ReturnType<typeof prepareHonchoRestore>> | undefined;
  let decided = false;
  try {
    await verifySet(folder, manifest);
    await requireSameVersions(opened, state, layout);
    const database = databaseOf(layout);
    checkLiveTrust(database, part(PARTS.database));
    const inside = relative(hermesHome, state.hermes.agentDir);
    if (
      state.hermes.agentDir &&
      !isAbsolute(inside) &&
      inside !== ".." &&
      !inside.startsWith(".." + sep) &&
      !["hermes-agent", "installs"].includes(inside.split(sep)[0] ?? "")
    )
      throw new BackupError(
        "hermes",
        "Recover onto a separate Hermes data home before switching the installed code",
      );
    options.step?.("hermes");
    if (held)
      for (const folder of ["in", join("before", HOME_PART)])
        mkdirSync(join(held, folder), { recursive: true, mode: 0o700 });
    const staged = held ? join(held, "in", HOME_PART) : target(hermesHome, true);
    await stageImport(
      state.hermes,
      part(PARTS.hermes),
      staged,
      [
        [manifest.hermes.home, hermesHome],
        [manifest.workspace, state.workspace],
      ],
      manifest.hermes.nested,
    );
    const proofs = manifest.primary
      ? await directoryProofs(staged, manifest.primary, true)
      : new Map<string, string>();
    if (held && proofs.has("default")) {
      // This home keeps its own folder, which is what proves the main Bot's.
      const root = await profileDirectory(realpathSync(hermesHome), "default");
      proofs.set("default", root?.proof ?? invalidBackup());
    }
    options.step?.("database");
    const next = target(database);
    copyFileSync(part(PARTS.database), next);
    chmodSync(next, 0o600);
    resetRestoredTrust(next, manifest.primary, proofs);
    const known = closeEndedAccess(next, database);
    const closed = closeEndedSenders(staged, known ? hermesHome : null);
    if (closed) recordClosedSenders(next, closed);
    if (held) {
      // Linked after the switch, which knows only the entries that were there when it began.
      if (manifest.hermes.links.default?.length)
        mkdirSync(join(staged, "plugins"), { recursive: true, mode: 0o700 });
      changes.push(
        ...homeEntries(
          hermesHome,
          staged,
          join(held, "before", HOME_PART),
          nestedFolders(hermesHome, [home, state.workspace]),
        ),
      );
    }
    for (const suffix of ["-wal", "-shm", "-journal"]) omit(database + suffix);
    const secret = target(layout.secret);
    copyFileSync(part(PARTS.secret), secret);
    chmodSync(secret, 0o600);
    omit(layout.ownerCode);
    if (options.waiting) omit(options.waiting);
    options.step?.("workspace");
    const workspaceAside =
      existsSync(state.workspace) && readdirSync(state.workspace).length
        ? aside(state.workspace)
        : null;
    const work = target(state.workspace);
    if (existsSync(part(WORKSPACE_ENTRY))) {
      cpSync(part(WORKSPACE_ENTRY), work, {
        recursive: true,
        errorOnExist: true,
        force: false,
        verbatimSymlinks: true,
      });
    } else mkdirSync(work, { mode: 0o700 });
    // An image holds no Docker to run memory's service in; everything else still goes back.
    if (manifest.honcho && state.installed) {
      options.step?.("memory");
      memory = await prepareHonchoRestore(home, {
        settings: parseEnv(readFileSync(part(PARTS.honchoEnv), "utf8")),
        dump: part(PARTS.honchoDump),
        serverPort: state.port,
      });
    }
    pending = switchGeneration(home, changes, options.afterMove);
    await activateLinks(layout, hermesHome, manifest.hermes.links);
    if (manifest.primary) {
      const adjusted = {
        ...manifest.primary,
        bindings: manifest.primary.bindings.map((b) => ({
          ...b,
          proof: proofs.get(b.profile) ?? "",
        })),
      };
      await directoryProofs(hermesHome, adjusted);
    }
    const result: RestoreResult = {
      hermesNote: null,
      workspaceAside,
      memory: memory ? "restored" : manifest.honcho ? "unsupported" : "absent",
    };
    if (memory) writeAtomic(marker, token, 0o600);
    decided = !!memory;
    options.carriedOut?.(result);
    pending.commit();
    decided = true;
    if (memory) {
      await memory.commit();
      rmSync(marker);
    }
    if (held) rmSync(join(held, "in"), { recursive: true, force: true });
    return result;
  } catch (error) {
    if (!decided) {
      pending?.rollback();
      await memory?.rollback();
      if (held) {
        if (!switchOpen(home)) rmSync(held, { recursive: true, force: true });
      } else
        for (const { staged } of changes)
          if (staged) rmSync(staged, { recursive: true, force: true });
    }
    throw error;
  } finally {
    rmSync(folder, { recursive: true, force: true });
    release();
  }
}

/**
 * The changes that turn one Hermes home into another without moving the home's own folder: each top
 * entry of the two goes in or out on its own. `kept` names folders inside it that are not Hermes's.
 */
function homeEntries(live: string, staged: string, before: string, kept: readonly string[]) {
  const others = new Set(kept.map((path) => path.split(sep)[0]));
  const changes: { live: string; staged: string | null; aside: string }[] = [];
  for (const name of new Set([...readdirSync(live), ...readdirSync(staged)])) {
    if (staysInHome(name) || others.has(name)) continue;
    const [now, next] = [live, staged].map((home) =>
      lstatSync(join(home, name), { throwIfNoEntry: false }),
    );
    // A socket or a link no backup holds belongs to what runs here, not to the company's data.
    if (!next && !now?.isFile() && !now?.isDirectory()) continue;
    changes.push({
      live: join(live, name),
      staged: next ? join(staged, name) : null,
      aside: join(before, name),
    });
  }
  return changes;
}

/**
 * Refuses a Novogent without an installer whose folders cannot be exchanged by a rename: its Hermes
 * home, working folder and own folder must be in one volume, and none of them a volume by itself.
 */
export function requireMovable(home: string, state: RecoveryState): void {
  const hermesHome = hermesHomeOf(state);
  const device = (path: string) => lstatSync(path).dev;
  const movable = ownVolume(home, hermesHome)
    ? [home, state.workspace].every((path) => device(path) === device(hermesHome))
    : [hermesHome, state.workspace].every((path) => device(path) === device(dirname(path)));
  if (!movable)
    throw new BackupError(
      "archive",
      "Novogent's folder, the Hermes home and the working folder must be in one volume for a restore",
    );
}

const commitPoint = (home: string) => join(backupFiles(home).folder, ".commit-memory");

/** Settles a restore whose process ended partway: back to the old data, or on to the new. */
export async function recoverInterrupted(home: string) {
  const marker = commitPoint(home);
  const commit = existsSync(marker);
  recoverSwitch(home, commit);
  await recoverHonchoRestore(home, commit ? "commit" : "rollback");
  if (commit) rmSync(marker);
}
