import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { writeAtomic } from "../state";
import { DEFAULT_SCHEDULE, isSchedule } from "./schedule";
import { lastBackupSchema, s3TargetSchema } from "./schemas";

/**
 * Where an installation keeps its backups, their settings, the mark of a backup running, the
 * record of its last restore, the restore that waits for the server's next start, the gateways
 * that one stopped and a backup file a person uploaded to restore.
 */
export function backupFiles(home: string) {
  const folder = join(home, "backups");
  return {
    folder,
    settings: join(home, "backup.json"),
    running: join(folder, ".running"),
    restore: join(folder, ".restore.json"),
    waiting: join(home, "restore-next.json"),
    gateways: join(folder, ".stopped-gateways.json"),
    upload: (id: string) => join(folder, `.upload-${id}.age`),
  };
}

/** How many backups each place keeps, the newest first, unless the owner sets another. */
export const DEFAULT_KEEP = 7;

/** The most backups a place keeps: a bound on the input, not a choice the owner picks from. */
export const MAX_KEEP = 10_000;

export const backupSettingsSchema = z.object({
  /** Backups run on the schedule; off keeps the key and the places for when they run again. */
  on: z.boolean(),
  /** The public half of the owner's recovery key, which every backup is encrypted to. */
  recipient: z.string().nullable(),
  /** A cron pattern on the server's clock, nightly unless the owner sets another. */
  schedule: z
    .string()
    .trim()
    .refine(isSchedule, "A cron pattern that runs")
    .default(DEFAULT_SCHEDULE),
  keep: z.number().int().min(1).max(MAX_KEEP),
  /** The most room the backups of one place take, in bytes; null for no limit. */
  maxBytes: z.number().int().positive().nullable().default(null),
  /** A folder on this computer each backup is also copied into: another disk, a synced folder. */
  folder: z.string().nullable(),
  s3: s3TargetSchema.nullable(),
  last: lastBackupSchema.nullable(),
});
export type BackupSettings = z.infer<typeof backupSettingsSchema>;

const NONE: BackupSettings = {
  on: false,
  recipient: null,
  schedule: DEFAULT_SCHEDULE,
  keep: DEFAULT_KEEP,
  maxBytes: null,
  folder: null,
  s3: null,
  last: null,
};

/** The installation's backup settings (`backup.json`); none written yet reads as backups off. */
export function readBackupSettings(home: string): BackupSettings {
  const file = backupFiles(home).settings;
  if (!existsSync(file)) return { ...NONE };
  return backupSettingsSchema.parse(JSON.parse(readFileSync(file, "utf8")));
}

/**
 * Changes the settings; the file holds the storage's secret key, so only the installation's user
 * reads it, as with `novogent.env`.
 */
export function changeBackupSettings(
  home: string,
  change: (settings: BackupSettings) => BackupSettings,
): BackupSettings {
  const next = backupSettingsSchema.parse(change(readBackupSettings(home)));
  writeAtomic(backupFiles(home).settings, `${JSON.stringify(next, null, 2)}\n`, 0o600);
  return next;
}
