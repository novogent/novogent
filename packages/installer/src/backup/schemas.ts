import { z } from "zod";

// Zod only: the API's schemas hand these shapes to every client, so a Node import here would
// reach the web bundle.

/** Storage that speaks the S3 API: Amazon S3, Cloudflare R2, Backblaze B2, MinIO and others. */
export const s3TargetSchema = z.object({
  /** The service's address, such as `https://<account>.r2.cloudflarestorage.com`. */
  endpoint: z.url({ protocol: /^https?$/ }),
  /** `auto` for Cloudflare R2. */
  region: z.string().trim().min(1).max(64),
  bucket: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/),
  /** A folder inside the bucket, such as `novogent/`; empty for the bucket's top. */
  prefix: z
    .string()
    .trim()
    .max(512)
    .regex(/^(?:[A-Za-z0-9._-]+\/)*$/),
  accessKeyId: z.string().trim().min(1).max(256),
  secretAccessKey: z.string().trim().min(1).max(512),
});
export type S3Target = z.infer<typeof s3TargetSchema>;

/**
 * A part of the installation a backup could not hold, which the owner is told about.
 * `memoryElsewhere`: a memory service Novogent uses but does not run, whose data no run can reach.
 */
export const backupMissingSchema = z.enum(["memory", "hermesFiles", "machines", "memoryElsewhere"]);
export type BackupMissing = z.infer<typeof backupMissingSchema>;

/** Whether what a backup lacks keeps it from being restored; memory kept elsewhere stays there. */
export const isIncomplete = (missing: readonly BackupMissing[]): boolean =>
  missing.some((part) => part !== "memoryElsewhere");

/** Why a backup did not happen. `changed`: Hermes wrote something while each try was made. */
export const backupProblemSchema = z.enum([
  "off",
  "notInstalled",
  "busy",
  "changed",
  "hermes",
  "database",
  "archive",
]);
export type BackupProblem = z.infer<typeof backupProblemSchema>;

const copyResultSchema = z.enum(["copied", "failed"]);

/** The last backup that ran, successful or not, with what became of its copies. */
export const lastBackupSchema = z.object({
  at: z.iso.datetime(),
  /** The backup's file name, or null when it failed. */
  name: z.string().nullable(),
  size: z.number().int().nonnegative().nullable(),
  problem: backupProblemSchema.nullable(),
  missing: z.array(backupMissingSchema),
  /** Null when no folder or no storage is set. */
  folder: copyResultSchema.nullable(),
  s3: copyResultSchema.nullable(),
});
export type LastBackup = z.infer<typeof lastBackupSchema>;

/** A backup's file name: when it was made, and a word for one made before a restore. */
export const BACKUP_NAME =
  /^novogent-backup-(\d{4}-\d{2}-\d{2}-\d{6})(-partial)?(-before-restore)?\.age$/;

/** A backup file a person sent from their device, by the id its upload got. */
export const UPLOAD_ID = /^[0-9a-f]{24}$/;

/**
 * The backup a restore puts in place: one the installation keeps (`here`), one in the folder or
 * the S3 storage its backups are copied to, or a file a person uploaded.
 */
export const restoreSourceSchema = z.discriminatedUnion("place", [
  z.object({ place: z.enum(["here", "folder", "s3"]), name: z.string().regex(BACKUP_NAME) }),
  z.object({ place: z.literal("upload"), id: z.string().regex(UPLOAD_ID) }),
]);
export type RestoreSource = z.infer<typeof restoreSourceSchema>;

/** What a restore is doing, in the order it does it. */
export const restoreStageSchema = z.enum([
  "fetching",
  "opening",
  "undoPoint",
  "stopping",
  "hermes",
  "database",
  "workspace",
  "memory",
  "starting",
]);
export type RestoreStage = z.infer<typeof restoreStageSchema>;

/**
 * Why a restore did not happen. `noService` and `updating` are the server's own refusals: nothing
 * restarts it, or Hermes is being updated. `undoPoint`: this installation could not be backed up
 * first. `otherVersion`: another Novogent or Hermes made the backup. `otherAccess`: the people here
 * are not those of the backup. `lost`: the restore's process ended without saying how.
 */
export const restoreProblemSchema = z.enum([
  "notInstalled",
  "noService",
  "busy",
  "updating",
  "noFile",
  "fetch",
  "wrongKey",
  "notABackup",
  "otherVersion",
  "otherAccess",
  "undoPoint",
  "hermesRefused",
  "failed",
  "lost",
]);
export type RestoreProblem = z.infer<typeof restoreProblemSchema>;

/** How a restore ended. A failure says whether the installation's data changed before it. */
export const restoreEndSchema = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("done"),
    at: z.iso.datetime(),
    /** When the backup now in place was made. */
    backupAt: z.iso.datetime(),
    /** The backup taken of the installation it replaced, which undoes the restore. */
    undo: z.string(),
    /** Lines Hermes printed when its import left files out. */
    hermesNote: z.string().nullable(),
    /** Where the working folder that was here went, when it had anything in it. */
    workspaceAside: z.string().nullable(),
    memory: z.enum(["restored", "absent", "failed"]),
    /** `startYourself`: no service starts this installation's server. */
    server: z.enum(["started", "notAnswering", "startYourself"]),
  }),
  z.object({
    outcome: z.literal("failed"),
    at: z.iso.datetime(),
    problem: restoreProblemSchema,
    /** Why the backup taken first failed, for `undoPoint`. */
    backupProblem: backupProblemSchema.nullable(),
    changed: z.boolean(),
    undo: z.string().nullable(),
    /** Hermes's own words when it refused the backup. */
    detail: z.string().nullable(),
  }),
]);
export type RestoreEnd = z.infer<typeof restoreEndSchema>;

/**
 * The installation's record of its last restore (`backups/.restore.json`), which the restore's own
 * process writes as it goes: it stops the server, so the server reads how it went from here.
 */
export const restoreRecordSchema = z.object({
  startedAt: z.iso.datetime(),
  /** The process running it; a record without an end whose process is gone was lost. */
  pid: z.number().int().positive(),
  /** That process by its id and start (`processMark`), so a later one is not taken for it. */
  mark: z.string().optional(),
  stage: restoreStageSchema,
  backupAt: z.iso.datetime().nullable(),
  undo: z.string().nullable(),
  end: restoreEndSchema.nullable(),
});
export type RestoreRecord = z.infer<typeof restoreRecordSchema>;
