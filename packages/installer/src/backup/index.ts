// The installation's backups: made by the server on the owner's schedule and on demand from Settings
// or the `novogent` command, and restored from Settings or by `novogent restore`, on this computer or
// another one.

export {
  captureRequestSchema,
  captureCompanion,
  companionMark,
  type CaptureRequest,
} from "./snapshot";
export { KEEP_FREE_BYTES } from "./archive";
export { listenForBackup, serverBackup } from "./handoff";
export { BackupError } from "./errors";
export { isRecoveryKey, makeRecoveryKey, recoveryKeyIn } from "./keys";
export {
  backupSummarySchema,
  type FindPeer,
  canBackUp,
  hermesHomeOf,
  isBackupName,
  makeBackup,
  manifestSchema,
  sidecarOf,
  type BackupManifest,
  type BackupStep,
  type MadeBackup,
} from "./make";
export { recoverInstalledRestore } from "./next-start";
export { lastRestore, runningRestore } from "./restore-record";
export {
  movePaths,
  openBackup,
  restoreOpened,
  type OpenedBackup,
  type RestoreResult,
  type RestoreStep,
} from "./restore";
export {
  restorableBackups,
  restoreAsked,
  restoreWay,
  runRestore,
  startRestore,
  type RestorableBackup,
  type RestoreFrom,
  type RestoreReport,
  type RestoreRequest,
} from "./restore-run";
export { beyondKeep, runBackup, type BackupRun } from "./run-backup";
export { checkS3, S3Error } from "./s3";
export { DEFAULT_SCHEDULE, dueAt, isSchedule, scheduleRuns } from "./schedule";
export {
  backupMissingSchema,
  isIncomplete,
  backupProblemSchema,
  lastBackupSchema,
  s3TargetSchema,
  type BackupMissing,
  type BackupProblem,
  type LastBackup,
  type RestoreEnd,
  type RestoreProblem,
  type RestoreRecord,
  type RestoreSource,
  type RestoreStage,
  type S3Target,
} from "./schemas";
export {
  backupFiles,
  changeBackupSettings,
  DEFAULT_KEEP,
  MAX_KEEP,
  readBackupSettings,
  type BackupSettings,
} from "./settings";
