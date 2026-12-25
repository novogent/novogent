import { existsSync, readFileSync } from "node:fs";

import { z } from "zod";

import { writeAtomic } from "../state";
import { alive, markAlive, processMark } from "./running";
import {
  restoreRecordSchema,
  restoreStageSchema,
  UPLOAD_ID,
  type RestoreEnd,
  type RestoreProblem,
  type RestoreRecord,
} from "./schemas";
import { backupFiles } from "./settings";

// What an installation keeps on its disk about a restore: how the last one goes or went, and the one
// that waits for the server's next start.

/** The installation's record of its last restore, or null when it never ran one. */
export function readRestoreRecord(home: string): RestoreRecord | null {
  const file = backupFiles(home).restore;
  if (!existsSync(file)) return null;
  try {
    return restoreRecordSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    return null;
  }
}

export function writeRestoreRecord(home: string, record: RestoreRecord): void {
  writeAtomic(backupFiles(home).restore, JSON.stringify(record), 0o600);
}

/** The record of a restore that begins now in the process `pid`. */
export const newRestoreRecord = (pid = process.pid): RestoreRecord => ({
  startedAt: new Date().toISOString(),
  pid,
  mark: processMark(pid),
  stage: "opening",
  backupAt: null,
  undo: null,
  end: null,
});

export const failedRestore = (
  problem: RestoreProblem,
  more: Partial<Extract<RestoreEnd, { outcome: "failed" }>> = {},
): Extract<RestoreEnd, { outcome: "failed" }> => ({
  outcome: "failed",
  at: new Date().toISOString(),
  problem,
  backupProblem: null,
  changed: false,
  undo: null,
  detail: null,
  ...more,
});

const goesOn = (home: string, record: RestoreRecord) =>
  existsSync(backupFiles(home).waiting) ||
  (record.mark ? markAlive(record.mark) : alive(record.pid));

/** The restore running in the installation now or waiting for its next start, or null. */
export function runningRestore(home: string): RestoreRecord | null {
  const record = readRestoreRecord(home);
  return record && !record.end && goesOn(home, record) ? record : null;
}

const CHANGES_FROM = restoreStageSchema.options.indexOf("hermes");

/** How the installation's last restore ended; one whose process is gone without an end was lost. */
export function lastRestore(home: string): RestoreEnd | null {
  const record = readRestoreRecord(home);
  if (!record || record.end) return record?.end ?? null;
  if (goesOn(home, record)) return null;
  return failedRestore("lost", {
    at: record.startedAt,
    changed: restoreStageSchema.options.indexOf(record.stage) >= CHANGES_FROM,
    undo: record.undo,
  });
}

/**
 * A restore opened and proven while the server ran, for its next start to put in place. It names the
 * opened backup's folder inside `backups/`; the recovery key is in no file.
 */
const waitingRestoreSchema = z.strictObject({
  folder: z.string().regex(/^\.restore-[a-f0-9-]{36}$/),
  startedAt: z.iso.datetime(),
  backupAt: z.iso.datetime(),
  undo: z.string(),
  /** The uploaded file it came from, removed once the restore is done. */
  upload: z.string().regex(UPLOAD_ID).nullable(),
  /** The starts that began it; one that keeps ending the server must not stop it for good. */
  attempts: z.number().int().nonnegative(),
});
export type WaitingRestore = z.infer<typeof waitingRestoreSchema>;

export function writeWaitingRestore(home: string, waiting: WaitingRestore): void {
  writeAtomic(backupFiles(home).waiting, JSON.stringify(waiting), 0o600);
}

/** The restore that waits; throws when its file cannot be read. */
export const readWaitingRestore = (home: string): WaitingRestore =>
  waitingRestoreSchema.parse(JSON.parse(readFileSync(backupFiles(home).waiting, "utf8")));
