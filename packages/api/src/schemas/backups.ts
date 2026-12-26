import {
  backupProblemSchema,
  lastBackupSchema,
  restoreEndSchema,
  restoreSourceSchema,
  restoreStageSchema,
  s3TargetSchema,
  UPLOAD_ID,
} from "@novogent/installer/backup/schemas";
import { z } from "zod";

import { UPLOAD_CHUNK_BYTES } from "./files.ts";
import { secret } from "./secret.ts";

// The installation's backups (Settings, Backups): every client reads these, so they hold only zod;
// the installer's backup settings (`@novogent/installer/backup`) are the server's side of them.

export {
  backupMissingSchema,
  backupProblemSchema,
  lastBackupSchema,
  restoreEndSchema,
  restoreSourceSchema,
  type BackupMissing,
  type BackupProblem,
  type LastBackup,
  type RestoreEnd,
  type RestoreProblem,
  type RestoreSource,
  type RestoreStage,
} from "@novogent/installer/backup/schemas";

/** What a backup is doing. */
export const backupStepSchema = z.enum(["hermes", "database", "memory", "archive", "folder", "s3"]);
export type BackupStep = z.infer<typeof backupStepSchema>;

/** A backup kept on the server, newest first. */
export const keptBackupSchema = z.object({
  name: z.string(),
  at: z.iso.datetime(),
  size: z.number().int().nonnegative(),
  /** Memory's database is in it. */
  memory: z.boolean(),
  /** The summary lists no missing parts. Opening the archive still verifies its contents. */
  complete: z.boolean(),
  /** A restore took it of the installation it replaced. */
  beforeRestore: z.boolean(),
});
export type KeptBackup = z.infer<typeof keptBackupSchema>;

/** The S3 storage settings as the app shows them: the secret key never leaves the server. */
export const s3SummarySchema = z.object({
  endpoint: z.string(),
  region: z.string(),
  bucket: z.string(),
  prefix: z.string(),
  accessKeyId: z.string(),
});
export type S3Summary = z.infer<typeof s3SummarySchema>;

/**
 * Restoring from the app. `way` is `here` where a service starts the server again after the
 * restore stopped it; `restart` in a container, where the server ends and its next start carries the
 * restore out, so the container has to start again; `noService` where nothing does, so a restore
 * runs with `novogent restore` on the server's computer. `last` is how the last restore ended,
 * read after the server's restart.
 */
export const restoreStatusSchema = z.object({
  way: z.enum(["here", "restart", "noService"]),
  /** The stage a restore running now is at. */
  running: restoreStageSchema.nullable(),
  last: restoreEndSchema.nullable(),
});
export type RestoreStatus = z.infer<typeof restoreStatusSchema>;

export const backupStatusSchema = z.object({
  /** False where the server runs without an installation folder (development). */
  available: z.boolean(),
  /**
   * The backups kept here lie in the volume that holds the company (a container), so they are lost
   * with it; only S3 storage, a folder outside that volume or a downloaded copy survives that.
   */
  sameVolume: z.boolean(),
  on: z.boolean(),
  /** A recovery key was made; without one nothing can be backed up. */
  hasKey: z.boolean(),
  /** The cron pattern backups run on, read on the server's clock. */
  schedule: z.string(),
  /** The server's time zone, which the schedule's hours are in. */
  zone: z.string(),
  keep: z.number().int().positive(),
  /** The most room the backups of one place take, in bytes; null for no limit. */
  maxBytes: z.number().int().positive().nullable(),
  folder: z.string().nullable(),
  s3: s3SummarySchema.nullable(),
  last: lastBackupSchema.nullable(),
  /** The step a backup running now is at. */
  running: backupStepSchema.nullable(),
  /** When the next scheduled backup runs; null while backups are off or the schedule never runs. */
  next: z.iso.datetime().nullable(),
  /** The folder on the server the backups are kept in. */
  location: z.string().nullable(),
  backups: z.array(keptBackupSchema),
  /** Null where the server has no installation to restore. */
  restore: restoreStatusSchema.nullable(),
});
export type BackupStatus = z.infer<typeof backupStatusSchema>;

/** A backup listed for restore, by its nearest copy. */
export const restorableBackupSchema = z.object({
  place: z.enum(["here", "folder", "s3"]),
  name: z.string(),
  /** From the summary beside it, else read from its name on the server's clock. */
  at: z.iso.datetime(),
  /** Null for one in S3 storage. */
  size: z.number().int().nonnegative().nullable(),
  /** Whether memory's database is in it; null without a summary beside it. */
  memory: z.boolean().nullable(),
  /** Null without a readable summary. A known incomplete backup cannot restore a company. */
  complete: z.boolean().nullable(),
  beforeRestore: z.boolean(),
});
export type RestorableBackup = z.infer<typeof restorableBackupSchema>;

/** Every listed backup, newest first, and the places that did not answer. */
export const restorableSchema = z.object({
  backups: z.array(restorableBackupSchema),
  unread: z.array(z.enum(["folder", "s3"])),
});

/**
 * The backup to restore and its recovery key: the key alone or the key file Settings saved. A Bot
 * never fills the key; the owner types it on the card `request_secret` opens.
 */
export const restoreInputSchema = z.object({
  source: restoreSourceSchema,
  key: secret(z.string().trim().min(1).max(8192)),
});

/**
 * What a restore reports as it goes. `started`: the recovery key opened the backup and the restore
 * is under way; it stops this server, so `backups.status` says how it ended once the server is back.
 */
export const restoreEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("step"),
    step: restoreStageSchema,
    /** When the backup being restored was made, once it is open. */
    backupAt: z.iso.datetime().nullable(),
  }),
  z.object({ type: z.literal("started"), backupAt: z.iso.datetime().nullable() }),
  z.object({ type: z.literal("ended"), end: restoreEndSchema }),
]);
export type RestoreEvent = z.infer<typeof restoreEventSchema>;

/** The largest backup file a person uploads: a bound on the input, not a limit a company meets. */
export const BACKUP_UPLOAD_MAX_BYTES = 1024 ** 4;
/** What one upload call carries, as an upload to the working folder does. */
export const BACKUP_UPLOAD_CHUNK_BYTES = UPLOAD_CHUNK_BYTES;

export const backupUploadIdSchema = z.string().regex(UPLOAD_ID);

/** A backup file on its way from a person's device, restored by its `id` once it is whole. */
export const backupUploadSchema = z.object({
  id: backupUploadIdSchema,
  size: z.number().int().min(1),
  /** Bytes the server holds; the next chunk starts here. */
  offset: z.number().int().min(0),
});
export type BackupUpload = z.infer<typeof backupUploadSchema>;

/** The most backups a place keeps; the installer's own bound on its settings is the same. */
export const BACKUP_KEEP_MAX = 10_000;

/** How many backups each place keeps, the newest first. */
export const backupKeepSchema = z.number().int().min(1).max(BACKUP_KEEP_MAX);

/**
 * The most room one place's backups take, in bytes, the oldest going first and the newest always
 * staying; null for no limit, and what is set stays when it is left out.
 */
export const backupMaxBytesSchema = z.number().int().positive().nullable();

/**
 * A cron pattern of five fields (minute, hour, day of the month, month, day of the week) or a
 * nickname such as `@daily`; the server checks that it parses and runs.
 */
export const backupScheduleSchema = z.string().trim().min(1).max(120);

/** Patterns Settings offers as shortcuts into the schedule field, which takes any pattern. */
export const BACKUP_SCHEDULE_SHORTCUTS = {
  nightly: "0 4 * * *",
  sixHours: "0 */6 * * *",
  hourly: "0 * * * *",
  weekly: "0 4 * * 0",
} as const;

/** The next times a pattern runs, for the owner to see before saving it; none when it is not one. */
export const backupSchedulePreviewSchema = z.object({
  valid: z.boolean(),
  runs: z.array(z.iso.datetime()),
});

/** A folder on the server's computer, such as another disk or a synced folder; null stops copies. */
export const backupFolderInputSchema = z.object({
  folder: z
    .string()
    .trim()
    .min(1)
    .max(1024)
    .refine((path) => path.startsWith("/") || /^[A-Za-z]:[\\/]/.test(path), "A full path")
    .nullable(),
});

/**
 * S3-compatible storage. An empty secret key keeps the one saved for the same address, region,
 * bucket and access key, so the app can change the prefix without asking for the secret again.
 */
export const backupS3InputSchema = z.object({
  target: s3TargetSchema
    .extend({
      endpoint: s3TargetSchema.shape.endpoint.max(512),
      secretAccessKey: secret(z.string().trim().max(512)),
    })
    .nullable(),
});
export type BackupS3Input = z.infer<typeof backupS3InputSchema>;

/** What a backup reports as it goes; it ends with `done` or `failed`. */
export const backupEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("step"), step: backupStepSchema }),
  z.object({ type: z.literal("failed"), problem: backupProblemSchema }),
  z.object({ type: z.literal("done"), last: lastBackupSchema }),
]);
export type BackupEvent = z.infer<typeof backupEventSchema>;

/** A recovery key, shown to the owner once and kept nowhere on the server. */
export const recoveryKeySchema = z.object({ key: secret(z.string()) });
