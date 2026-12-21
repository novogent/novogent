import { copyFileSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";

import { BackupError } from "./errors";
import { isBackupName, makeBackup, sidecarOf, type BackupStep, type FindPeer } from "./make";
import { deleteFromS3, listS3, uploadToS3 } from "./s3";
import { backupProblemSchema, type LastBackup } from "./schemas";
import { backupFiles, changeBackupSettings, readBackupSettings } from "./settings";

/** Backups a restore took first are kept apart from the others, this many of them. */
const KEEP_BEFORE_RESTORE = 3;

/** The backups among `names` past the newest `keep`, and past the newest few taken before a restore. */
export function beyondKeep(names: readonly string[], keep: number): string[] {
  const backups = names.filter(isBackupName).toSorted().toReversed();
  // A run with a missing machine must never evict a complete recovery point, even on S3.
  const scheduled = backups.filter((name) => !name.endsWith("-before-restore.age"));
  const regular = scheduled.filter((name) => !name.endsWith("-partial.age"));
  const partial = scheduled.filter((name) => name.endsWith("-partial.age"));
  const beforeRestore = backups.filter((name) => name.endsWith("-before-restore.age"));
  return [
    ...regular.slice(keep),
    ...partial.slice(keep),
    ...beforeRestore.filter((n) => !n.includes("-partial-")).slice(KEEP_BEFORE_RESTORE),
    ...beforeRestore.filter((n) => n.includes("-partial-")).slice(KEEP_BEFORE_RESTORE),
  ];
}

function pruneFolder(folder: string, keep: number): void {
  for (const name of beyondKeep(readdirSync(folder), keep)) {
    const file = join(folder, name);
    rmSync(file, { force: true });
    rmSync(sidecarOf(file), { force: true });
  }
}

/** Copies into an existing folder only: a backup disk that is not mounted fails the copy. */
function copyToFolder(file: string, name: string, folder: string, keep: number): void {
  const target = join(folder, name);
  copyFileSync(file, `${target}.part`);
  renameSync(`${target}.part`, target);
  copyFileSync(sidecarOf(file), sidecarOf(target));
  pruneFolder(folder, keep);
}

export interface BackupRun {
  last: LastBackup;
  /** What went wrong with a copy, for the log; the owner sees only that it failed. */
  notes: string[];
}

/**
 * Makes a backup with the installation's settings and records how it went: it keeps the newest
 * backups on this computer, then copies the new one into the folder and the S3 storage the owner
 * set, each keeping as many. A copy that fails leaves the backup itself in place.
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
    // Another run holding the mark is that run's to record.
    if (!(problem.success && problem.data === "busy"))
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
  pruneFolder(backupFiles(home).folder, settings.keep);
  let folder: LastBackup["folder"] = null;
  if (settings.folder) {
    options.step?.("folder");
    try {
      copyToFolder(made.file, made.name, settings.folder, settings.keep);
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
      for (const name of beyondKeep(await listS3(settings.s3), settings.keep))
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
