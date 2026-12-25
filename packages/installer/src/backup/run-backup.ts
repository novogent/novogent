import { copyFileSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

import { BackupError } from "./errors";
import { isBackupName, makeBackup, sidecarOf, type BackupStep, type FindPeer } from "./make";
import { deleteFromS3, listS3, uploadToS3, type StoredFile } from "./s3";
import { backupProblemSchema, type LastBackup } from "./schemas";
import {
  backupFiles,
  changeBackupSettings,
  readBackupSettings,
  type BackupSettings,
} from "./settings";

/** Backups a restore took first are kept apart from the others, this many of them. */
const KEEP_BEFORE_RESTORE = 3;

type Retention = Pick<BackupSettings, "keep" | "maxBytes">;

/**
 * The backups of one place to delete: those past the newest `keep` and past the newest few taken
 * before a restore, then the oldest until the rest fit in `maxBytes`, partial ones first. The newest
 * of each kind stays whatever its size.
 */
export function beyondKeep(stored: readonly StoredFile[], { keep, maxBytes }: Retention): string[] {
  const sizes = new Map(stored.map(({ name, size }) => [name, size]));
  const backups = [...sizes.keys()].filter(isBackupName).toSorted().toReversed();
  // A run with a missing machine must never evict a complete recovery point, even on S3.
  const scheduled = backups.filter((name) => !name.endsWith("-before-restore.age"));
  const regular = scheduled.filter((name) => !name.endsWith("-partial.age"));
  const partial = scheduled.filter((name) => name.endsWith("-partial.age"));
  const beforeRestore = backups.filter((name) => name.endsWith("-before-restore.age"));
  const undo = beforeRestore.filter((name) => !name.includes("-partial-"));
  const partialUndo = beforeRestore.filter((name) => name.includes("-partial-"));
  const gone = [
    ...regular.slice(keep),
    ...partial.slice(keep),
    ...undo.slice(KEEP_BEFORE_RESTORE),
    ...partialUndo.slice(KEEP_BEFORE_RESTORE),
  ];
  if (maxBytes === null) return gone;
  const past = new Set(gone);
  let total = 0;
  for (const name of backups) if (!past.has(name)) total += sizes.get(name) ?? 0;
  const spare = (...kinds: string[][]) =>
    kinds
      .flatMap((kind) => kind.slice(1))
      .filter((name) => !past.has(name))
      .toSorted();
  for (const name of [...spare(partial, partialUndo), ...spare(regular, undo)]) {
    if (total <= maxBytes) break;
    total -= sizes.get(name) ?? 0;
    gone.push(name);
  }
  return gone;
}

function pruneFolder(folder: string, retention: Retention): void {
  const stored = readdirSync(folder).map((name) => ({
    name,
    size: statSync(join(folder, name), { throwIfNoEntry: false })?.size ?? 0,
  }));
  for (const name of beyondKeep(stored, retention)) {
    const file = join(folder, name);
    rmSync(file, { force: true });
    rmSync(sidecarOf(file), { force: true });
  }
}

/** Copies into an existing folder only: a backup disk that is not mounted fails the copy. */
function copyToFolder(file: string, name: string, folder: string, retention: Retention): void {
  const target = join(folder, name);
  copyFileSync(file, `${target}.part`);
  renameSync(`${target}.part`, target);
  copyFileSync(sidecarOf(file), sidecarOf(target));
  pruneFolder(folder, retention);
}

export interface BackupRun {
  last: LastBackup;
  /** What went wrong with a copy, for the log; the owner sees only that it failed. */
  notes: string[];
}

/**
 * Makes a backup with the installation's settings and records how it went: it keeps the newest
 * backups on this computer, then copies the new one into the folder and the S3 storage the owner
 * set, each keeping as many within the same room. A copy that fails leaves the backup itself in place.
 */
export async function runBackup(
  home: string,
  options: { peer?: FindPeer; step?: (step: BackupStep) => void; now?: Date } = {},
): Promise<BackupRun> {
  const settings = readBackupSettings(home);
  const at = (options.now ?? new Date()).toISOString();
  const record = (last: LastBackup) => changeBackupSettings(home, (now) => ({ ...now, last }));
  if (!settings.recipient) throw new BackupError("off", "Backups have no recovery key yet");

  let made: Awaited<ReturnType<typeof makeBackup>>;
  try {
    made = await makeBackup(home, {
      recipient: settings.recipient,
      peer: options.peer,
      ...(options.step ? { step: options.step } : {}),
      ...(options.now ? { now: options.now } : {}),
    });
  } catch (error) {
    const problem = backupProblemSchema.safeParse(error instanceof BackupError && error.problem);
    // Another run holding the mark is that run's to record. Without a record the schedule tries
    // again within a minute, so a scheduled backup waits for a moment when the Bots are quiet.
    if (!(problem.success && (problem.data === "busy" || problem.data === "changed")))
      record({
        at,
        name: null,
        size: null,
        problem: problem.success ? problem.data : "archive",
        missing: [],
        folder: null,
        s3: null,
      });
    throw error;
  }

  const notes: string[] = [];
  pruneFolder(backupFiles(home).folder, settings);
  let folder: LastBackup["folder"] = null;
  if (settings.folder) {
    options.step?.("folder");
    try {
      copyToFolder(made.file, made.name, settings.folder, settings);
      folder = "copied";
    } catch (error) {
      folder = "failed";
      notes.push(`Copying to ${settings.folder}: ${String(error)}`);
    }
  }
  let s3: LastBackup["s3"] = null;
  if (settings.s3) {
    options.step?.("s3");
    try {
      await uploadToS3(settings.s3, made.file, made.name);
      for (const name of beyondKeep(await listS3(settings.s3), settings))
        await deleteFromS3(settings.s3, name);
      s3 = "copied";
    } catch (error) {
      s3 = "failed";
      notes.push(`Uploading to ${settings.s3.endpoint}: ${String(error)}`);
    }
  }
  const last: LastBackup = {
    at,
    name: made.name,
    size: made.size,
    problem: null,
    missing: made.manifest.missing,
    folder,
    s3,
  };
  record(last);
  return { last, notes };
}
