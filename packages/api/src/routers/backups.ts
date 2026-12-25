import { rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import {
  backupFiles,
  canBackUp,
  changeBackupSettings,
  checkS3,
  DEFAULT_KEEP,
  DEFAULT_SCHEDULE,
  isRecoveryKey,
  isSchedule,
  makeRecoveryKey,
  readBackupSettings,
  recoveryKeyIn,
  restorableBackups,
  restoreWay,
  S3Error,
  scheduleRuns,
} from "@novogent/installer/backup";
import { eventIterator, ORPCError } from "@orpc/server";
import { z } from "zod";

import { serverZone } from "../company/clock";
import { followBackup, nextBackup, runningStep, startBackup } from "../backups/job";
import { keptBackups } from "../backups/files";
import {
  addToUpload,
  cancelUpload,
  finishUpload,
  followRestore,
  restoreStatus,
  startOrFollowRestore,
  startUpload,
} from "../backups/restore";
import { superadminProcedure } from "../index";
import {
  BACKUP_UPLOAD_CHUNK_BYTES,
  BACKUP_UPLOAD_MAX_BYTES,
  backupEventSchema,
  backupFolderInputSchema,
  backupKeepSchema,
  backupMaxBytesSchema,
  backupS3InputSchema,
  backupSchedulePreviewSchema,
  backupScheduleSchema,
  backupStatusSchema,
  backupUploadIdSchema,
  backupUploadSchema,
  recoveryKeySchema,
  restorableSchema,
  restoreEventSchema,
  restoreInputSchema,
  type BackupStatus,
} from "../schemas/backups";

// The installation's backups (Settings, Backups): only the superadmin sees, changes and restores
// them, as a backup holds every secret of the company. The settings live in the installation's
// folder beside its database, where `novogent backup` and `novogent restore` read them too.

const notInstalled = () =>
  new ORPCError("PRECONDITION_FAILED", { message: "This server keeps no backups." });

function homeOf(installation: string | undefined): string {
  if (!installation || !canBackUp(installation)) throw notInstalled();
  return installation;
}

// @allow-console
const log = (line: string) => console.error(line);

function statusOf(installation: string | undefined): BackupStatus {
  if (!installation || !canBackUp(installation))
    return {
      available: false,
      sameVolume: false,
      on: false,
      hasKey: false,
      schedule: DEFAULT_SCHEDULE,
      zone: serverZone(),
      keep: DEFAULT_KEEP,
      maxBytes: null,
      folder: null,
      s3: null,
      last: null,
      running: null,
      next: null,
      location: null,
      backups: [],
      restore: null,
    };
  const settings = readBackupSettings(installation);
  const next = nextBackup(installation);
  return {
    available: true,
    sameVolume: restoreWay(installation) === "restart",
    on: settings.on,
    hasKey: settings.recipient !== null,
    schedule: settings.schedule,
    zone: serverZone(),
    keep: settings.keep,
    maxBytes: settings.maxBytes,
    folder: settings.folder,
    s3: settings.s3
      ? {
          endpoint: settings.s3.endpoint,
          region: settings.s3.region,
          bucket: settings.s3.bucket,
          prefix: settings.s3.prefix,
          accessKeyId: settings.s3.accessKeyId,
        }
      : null,
    // A problem or step only the installer knows fails to compile here.
    last: settings.last,
    running: runningStep(installation),
    next: next?.toISOString() ?? null,
    location: backupFiles(installation).folder,
    backups: keptBackups(installation),
    restore: restoreStatus(installation),
  };
}

export const backupsRouter = {
  status: superadminProcedure
    .output(backupStatusSchema)
    .handler(({ context }) => statusOf(context.installation)),

  /**
   * A new recovery key, returned this once: the server keeps only its public half. Backups made
   * before it still open only with the key they were made with.
   */
  newKey: superadminProcedure.output(recoveryKeySchema).handler(async ({ context }) => {
    const home = homeOf(context.installation);
    const { key, recipient } = await makeRecoveryKey();
    changeBackupSettings(home, (settings) => ({ ...settings, recipient }));
    return { key };
  }),

  /** Turns scheduled backups on, once the owner saved the key, and backs up right away. */
  turnOn: superadminProcedure
    .errors({ NO_KEY: { status: 409 } })
    .output(backupStatusSchema)
    .handler(({ context, errors }) => {
      const home = homeOf(context.installation);
      if (!readBackupSettings(home).recipient) throw errors.NO_KEY();
      changeBackupSettings(home, (settings) => ({ ...settings, on: true }));
      startBackup(home, log, context.installations);
      return statusOf(home);
    }),

  turnOff: superadminProcedure.output(backupStatusSchema).handler(({ context }) => {
    const home = homeOf(context.installation);
    changeBackupSettings(home, (settings) => ({ ...settings, on: false }));
    return statusOf(home);
  }),

  /** When backups run: any cron pattern that parses and runs, on the server's clock. */
  setSchedule: superadminProcedure
    .input(z.object({ schedule: backupScheduleSchema }))
    .errors({ BAD_SCHEDULE: { status: 400 } })
    .output(backupStatusSchema)
    .handler(({ context, input, errors }) => {
      const home = homeOf(context.installation);
      if (!isSchedule(input.schedule)) throw errors.BAD_SCHEDULE();
      changeBackupSettings(home, (settings) => ({ ...settings, schedule: input.schedule }));
      return statusOf(home);
    }),

  /** The next three times a pattern would run, for the owner to see while writing it. */
  previewSchedule: superadminProcedure
    .input(z.object({ schedule: backupScheduleSchema }))
    .output(backupSchedulePreviewSchema)
    .handler(({ input }) => {
      const runs = scheduleRuns(input.schedule, 3).map((run) => run.toISOString());
      return { valid: runs.length > 0, runs };
    }),

  /** How many backups each place keeps and the room they take, from the next backup on. */
  setKeep: superadminProcedure
    .input(z.object({ keep: backupKeepSchema, maxBytes: backupMaxBytesSchema.optional() }))
    .output(backupStatusSchema)
    .handler(({ context, input }) => {
      const home = homeOf(context.installation);
      changeBackupSettings(home, (settings) => ({
        ...settings,
        keep: input.keep,
        maxBytes: input.maxBytes === undefined ? settings.maxBytes : input.maxBytes,
      }));
      return statusOf(home);
    }),

  /** A folder each backup is also copied into; checked by writing a file there first. */
  setFolder: superadminProcedure
    .input(backupFolderInputSchema)
    .errors({ FOLDER_UNWRITABLE: { status: 400 } })
    .output(backupStatusSchema)
    .handler(async ({ context, input, errors }) => {
      const home = homeOf(context.installation);
      const folder = input.folder === null ? null : resolve(input.folder);
      if (folder !== null) {
        if (folder === backupFiles(home).folder) throw errors.FOLDER_UNWRITABLE();
        // The folder must exist: a backup disk that is not mounted must not fill the one under it.
        // Asynchronous, as a folder on a slow or special file system can take long to answer.
        try {
          if (!(await stat(folder)).isDirectory()) throw new Error("not a folder");
          const probe = join(folder, `.novogent-check-${process.pid}`);
          await writeFile(probe, "");
          await rm(probe);
        } catch {
          throw errors.FOLDER_UNWRITABLE();
        }
      }
      changeBackupSettings(home, (settings) => ({ ...settings, folder }));
      return statusOf(home);
    }),

  /** S3-compatible storage each backup is also uploaded to, checked with a small object first. */
  setS3: superadminProcedure
    .input(backupS3InputSchema)
    .errors({
      S3_REFUSED: {
        status: 400,
        data: z.object({ status: z.number(), code: z.string().nullable() }),
      },
      S3_UNREACHABLE: { status: 400 },
      S3_NEEDS_SECRET: { status: 400 },
    })
    .output(backupStatusSchema)
    .handler(async ({ context, input, errors }) => {
      const home = homeOf(context.installation);
      if (!input.target) {
        changeBackupSettings(home, (settings) => ({ ...settings, s3: null }));
        return statusOf(home);
      }
      const saved = readBackupSettings(home).s3;
      const { secretAccessKey: typed, ...place } = input.target;
      // A saved secret signs only for the place it was typed for, or another address could learn it.
      const same =
        saved?.endpoint === place.endpoint &&
        saved.region === place.region &&
        saved.bucket === place.bucket &&
        saved.accessKeyId === place.accessKeyId;
      const secretAccessKey = typed || (same ? saved.secretAccessKey : "");
      if (!secretAccessKey) throw errors.S3_NEEDS_SECRET();
      const target = { ...input.target, secretAccessKey };
      try {
        await checkS3(target);
      } catch (error) {
        if (error instanceof S3Error)
          throw errors.S3_REFUSED({ data: { status: error.status, code: error.code } });
        log(
          `Backup storage unreachable: ${error instanceof Error ? error.message : String(error)}`,
        );
        throw errors.S3_UNREACHABLE();
      }
      changeBackupSettings(home, (settings) => ({ ...settings, s3: target }));
      return statusOf(home);
    }),

  /** Backs up now, or follows the backup already running, until it ends. */
  run: superadminProcedure.output(eventIterator(backupEventSchema)).handler(async function* ({
    context,
    signal,
  }) {
    if (!context.installation || !canBackUp(context.installation)) {
      yield { type: "failed", problem: "notInstalled" } as const;
      return;
    }
    yield* followBackup(context.installation, signal, context.installations);
  }),

  /**
   * Every backup a restore can take, newest first: the ones the server keeps, and the ones only in
   * the folder or the S3 storage its backups are copied to.
   */
  restorable: superadminProcedure
    .output(restorableSchema)
    .handler(({ context }) => restorableBackups(homeOf(context.installation))),

  /**
   * Puts a backup in place of everything this installation holds: the Bots, their conversations,
   * the people and their sign-ins, the working folder and memory. It backs the installation up
   * first with the same recovery key (the `undo` its end names, restored the same way), then stops
   * Novogent, restores and starts it again. The stream ends with `started` once the key opened the
   * backup: Novogent is away for the minutes that follow, and `status` says how the restore ended
   * once it is back. A restore already running is followed instead. A key that does not open the
   * backup is refused before anything stops.
   */
  restore: superadminProcedure
    .input(restoreInputSchema)
    .errors({ WRONG_KEY: { status: 400 } })
    .output(eventIterator(restoreEventSchema))
    .handler(async function* ({ context, input, signal, errors }) {
      if (!isRecoveryKey(recoveryKeyIn(input.key))) throw errors.WRONG_KEY();
      for await (const event of startOrFollowRestore(context, input, signal)) {
        if (
          event.type === "ended" &&
          event.end.outcome === "failed" &&
          event.end.problem === "wrongKey"
        )
          throw errors.WRONG_KEY();
        yield event;
      }
    }),

  /** Follows the restore running now until it ends; with none running, how the last one ended. */
  followRestore: superadminProcedure
    .output(eventIterator(restoreEventSchema))
    .handler(async function* ({ context, signal }) {
      yield* followRestore(homeOf(context.installation), signal);
    }),

  /**
   * A backup file from a person's device, for a restore on a computer that keeps none: `start`
   * names its size, `chunk` sends the bytes in order (a refusal's `offset` says where the server
   * stands), `finish` closes it for `restore` to take by its id, and `cancel` drops it.
   */
  upload: {
    start: superadminProcedure
      .input(z.object({ size: z.number().int().min(1).max(BACKUP_UPLOAD_MAX_BYTES) }))
      .output(backupUploadSchema)
      .handler(({ context, input }) => startUpload(homeOf(context.installation), input.size)),

    chunk: superadminProcedure
      .input(
        z.object({
          id: backupUploadIdSchema,
          offset: z.number().int().min(0).max(BACKUP_UPLOAD_MAX_BYTES),
          bytes: z.file().max(BACKUP_UPLOAD_CHUNK_BYTES),
        }),
      )
      .output(backupUploadSchema)
      .handler(async ({ context, input }) =>
        addToUpload(
          homeOf(context.installation),
          input.id,
          input.offset,
          new Uint8Array(await input.bytes.arrayBuffer()),
        ),
      ),

    finish: superadminProcedure
      .input(z.object({ id: backupUploadIdSchema }))
      .output(backupUploadSchema)
      .handler(({ context, input }) => finishUpload(homeOf(context.installation), input.id)),

    cancel: superadminProcedure
      .input(z.object({ id: backupUploadIdSchema }))
      .output(z.object({ ok: z.boolean() }))
      .handler(({ context, input }) => {
        cancelUpload(homeOf(context.installation), input.id);
        return { ok: true };
      }),
  },
};
