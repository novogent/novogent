import { listeningServer, serverBackup } from "./handoff";
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { basename, join } from "node:path";

import { z } from "zod";

import { waitForServer } from "../finish";
import { layoutOf, packageOf, serviceHome } from "../layout";
import { restartServer, stopServer } from "../listening";
import { startGatewayService, stopGatewayOf } from "../steps/hermes";
import type { HonchoProblem } from "../steps/honcho";
import { serverService, servicesFor } from "../steps/service";
import { BackupError } from "./errors";
import { holdService } from "./running";
import {
  backupTimeOf,
  recoveryState,
  isBackupName,
  makeBackup,
  backupSummarySchema,
  sidecarOf,
  type BackupManifest,
  type MadeBackup,
} from "./make";
import {
  openBackup,
  recoverInterrupted,
  requireMovable,
  restoreOpened,
  type OpenedBackup,
  type RestoreResult,
} from "./restore";
import {
  failedRestore,
  newRestoreRecord,
  runningRestore,
  writeRestoreRecord,
  writeWaitingRestore,
  type WaitingRestore,
} from "./restore-record";
import { downloadFromS3, listS3 } from "./s3";
import {
  backupProblemSchema,
  isIncomplete,
  restoreSourceSchema,
  type RestoreEnd,
  type RestoreProblem,
  type RestoreRecord,
  type RestoreSource,
  type RestoreStage,
} from "./schemas";
import { backupFiles, readBackupSettings } from "./settings";

// A whole restore, for `novogent restore` and for Settings, Backups alike. It stops the server, so
// the app runs it in a process of its own (`startRestore`) and reads how it goes from the record
// that process writes, before and after the server's restart.

/**
 * How a restore can run. `here`: it stops the server and has its service start it again.
 * `noService`: a person starts the server, so only the command restores. `restart`: no installer
 * made this Novogent (an image), so the restore ends the server and its next start carries it out
 * (`next-start.ts`).
 */
export function restoreWay(home: string): "here" | "noService" | "restart" | "notInstalled" {
  const state = recoveryState(layoutOf(home));
  if (!state) return "notInstalled";
  if (!state.installed) return "restart";
  return servicesFor(state.service) ? "here" : "noService";
}

/** A backup a restore can put in place, and where the nearest copy of it is. */
export interface RestorableBackup {
  place: "here" | "folder" | "s3";
  name: string;
  /** From the summary beside it, else from its name on this computer's clock. */
  at: string;
  /** Null for one in S3 storage. */
  size: number | null;
  /** Whether memory's database is in it; null without a summary beside it. */
  memory: boolean | null;
  complete: boolean | null;
  beforeRestore: boolean;
}

function listed(
  place: RestorableBackup["place"],
  name: string,
  file: string | null,
): RestorableBackup {
  let manifest: z.infer<typeof backupSummarySchema> | null = null;
  if (file)
    try {
      manifest = backupSummarySchema.parse(JSON.parse(readFileSync(sidecarOf(file), "utf8")));
    } catch {
      // A backup copied by hand has no summary beside it; its name says when it was made.
    }
  return {
    place,
    name,
    at: manifest?.createdAt ?? (backupTimeOf(name) ?? new Date(0)).toISOString(),
    size: file ? statSync(file).size : null,
    memory: manifest?.honcho ?? null,
    complete: name.includes("-partial") ? false : manifest ? !isIncomplete(manifest.missing) : null,
    beforeRestore: name.endsWith("-before-restore.age"),
  };
}

const backupsIn = (place: "here" | "folder", folder: string): RestorableBackup[] =>
  readdirSync(folder)
    .filter(isBackupName)
    .map((name) => listed(place, name, join(folder, name)));

/**
 * Every backup the installation can restore, newest first: the ones it keeps, then the ones only
 * in the folder or the S3 storage its backups are copied to. `unread` names a place that did not
 * answer (a disk not mounted, storage out of reach).
 */
export async function restorableBackups(
  home: string,
): Promise<{ backups: RestorableBackup[]; unread: Array<"folder" | "s3"> }> {
  const settings = readBackupSettings(home);
  const here = backupFiles(home).folder;
  const found = existsSync(here) ? backupsIn("here", here) : [];
  const unread: Array<"folder" | "s3"> = [];
  if (settings.folder)
    try {
      found.push(...backupsIn("folder", settings.folder));
    } catch {
      unread.push("folder");
    }
  if (settings.s3)
    try {
      const names = (await listS3(settings.s3)).map(({ name }) => name);
      found.push(...names.filter(isBackupName).map((name) => listed("s3", name, null)));
    } catch {
      unread.push("s3");
    }
  // The same backup in several places is listed once, by its nearest copy.
  const byName = new Map<string, RestorableBackup>();
  for (const backup of found) if (!byName.has(backup.name)) byName.set(backup.name, backup);
  return { backups: [...byName.values()].toSorted((a, b) => b.at.localeCompare(a.at)), unread };
}

/** What a restore tells as it goes, beside the record it keeps. */
export interface RestoreReport {
  stage?: (stage: RestoreStage) => void;
  opened?: (manifest: BackupManifest) => void;
  undoMade?: (made: Pick<MadeBackup, "name" | "file">) => void;
  /** Why memory's Honcho could not be put back; the rest of the restore stands. */
  memoryFailed?: (problem: HonchoProblem) => void;
}

/** A backup to restore: one of the app's sources, or a file by its path for the `novogent` command. */
export type RestoreFrom = RestoreSource | { place: "file"; file: string };

class Stopped extends Error {
  constructor(
    readonly problem: RestoreProblem,
    readonly more: Partial<Extract<RestoreEnd, { outcome: "failed" }>> = {},
  ) {
    super(problem);
  }
}

/** The backup's file on this computer; one in S3 storage is downloaded first, into `fetched`. */
async function fileOf(
  home: string,
  source: RestoreFrom,
  stage: (stage: RestoreStage) => void,
): Promise<{ file: string; fetched: boolean }> {
  const files = backupFiles(home);
  if (source.place === "file") return { file: source.file, fetched: false };
  if (source.place === "upload") return { file: files.upload(source.id), fetched: false };
  if (source.place === "here") return { file: join(files.folder, source.name), fetched: false };
  const settings = readBackupSettings(home);
  if (source.place === "folder") {
    if (!settings.folder) throw new Stopped("noFile");
    return { file: join(settings.folder, source.name), fetched: false };
  }
  if (!settings.s3) throw new Stopped("noFile");
  stage("fetching");
  const file = join(files.folder, `.fetch-${process.pid}.age`);
  try {
    await downloadFromS3(settings.s3, source.name, file);
  } catch {
    rmSync(file, { force: true });
    throw new Stopped("fetch");
  }
  return { file, fetched: true };
}

/** Leaves an opened backup for the server's next start and ends the server that runs now. */
function endServerFor(
  home: string,
  opened: OpenedBackup,
  request: Pick<WaitingRestore, "startedAt" | "undo" | "upload">,
): void {
  try {
    const server = listeningServer(home);
    writeWaitingRestore(home, {
      ...request,
      folder: basename(opened.folder),
      backupAt: opened.manifest.createdAt,
      attempts: 0,
    });
    if (server) process.kill(server, "SIGTERM");
  } catch (error) {
    // A server that goes on would have its later work replaced by whichever restart comes next.
    rmSync(backupFiles(home).waiting, { force: true });
    rmSync(opened.folder, { recursive: true, force: true });
    throw error;
  }
}

/**
 * Puts a backup in place of the installation's data: opens it with the recovery key, backs this
 * installation up first with the same key (the undo), stops Novogent and its Bots, restores, and
 * starts them again. A wrong key or a file that is no backup ends it before anything stops, and
 * whatever stops it later, Novogent is started again. Every step goes into the installation's
 * record of the restore, which the app follows. Null when all is ready and the server's next start
 * carries the restore out (`restoreWay` "restart").
 */
export async function runRestore(
  home: string,
  source: RestoreFrom,
  keyText: string,
  report: RestoreReport = {},
  options: { serverWaitMs?: number } = {},
): Promise<RestoreEnd | null> {
  const layout = layoutOf(home);
  const service = layoutOf(serviceHome(home));
  const state = recoveryState(layout);
  if (!state) return failedRestore("notInstalled");
  const other = runningRestore(home);
  if (other && other.pid !== process.pid) return failedRestore("busy");

  let record = newRestoreRecord();
  const keep = (change: Partial<RestoreRecord>) => {
    record = { ...record, ...change };
    writeRestoreRecord(home, record);
  };
  const stage = (next: RestoreStage) => {
    keep({ stage: next });
    report.stage?.(next);
  };
  const end = (result: RestoreEnd): RestoreEnd => {
    keep({ end: result });
    return result;
  };
  let release: () => void;
  try {
    release = holdService(home);
  } catch (error) {
    if (error instanceof BackupError && error.problem === "busy") return end(failedRestore("busy"));
    throw error;
  }
  const services = servicesFor(state.service);
  const start = async (): Promise<Extract<RestoreEnd, { outcome: "done" }>["server"]> => {
    stage("starting");
    try {
      await recoverInterrupted(home);
      if (state.gatewayService) await startGatewayService(state.hermes);
      if (!services) return "startYourself";
      await restartServer(services, service, serverService(service));
      return (await waitForServer(layout, state.port, options.serverWaitMs)) === null
        ? "notAnswering"
        : "started";
    } catch {
      return "notAnswering";
    }
  };

  try {
    keep({});
    const { file, fetched } = await fileOf(home, source, stage);
    let opened: OpenedBackup;
    try {
      if (!existsSync(file) || !statSync(file).isFile()) throw new Stopped("noFile");
      stage("opening");
      opened = await openBackup(home, file, keyText);
    } catch (error) {
      if (
        error instanceof BackupError &&
        (error.problem === "wrongKey" || error.problem === "notABackup")
      )
        throw new Stopped(error.problem);
      if (
        error instanceof BackupError &&
        (error.problem === "otherVersion" || error.problem === "otherAccess")
      )
        throw new Stopped(error.problem, { detail: error.message });
      throw error;
    } finally {
      if (fetched) rmSync(file, { force: true });
    }
    const { manifest } = opened;
    keep({ backupAt: manifest.createdAt });
    report.opened?.(manifest);

    let undo: Pick<MadeBackup, "name" | "file">;
    try {
      if (!state.installed) requireMovable(home, state);
      stage("undoPoint");
      const asked = await serverBackup(home, manifest.recipient);
      if (asked?.kind === "undo")
        undo = { name: asked.name, file: join(backupFiles(home).folder, asked.name) };
      else {
        const saved = await makeBackup(home, {
          recipient: manifest.recipient,
          label: "before-restore",
        });
        if (isIncomplete(saved.manifest.missing))
          throw new BackupError("archive", "The undo point is incomplete");
        undo = saved;
      }
    } catch (error) {
      rmSync(opened.folder, { recursive: true, force: true });
      const problem = backupProblemSchema.safeParse(error instanceof BackupError && error.problem);
      if (!problem.success) throw error;
      throw problem.data === "busy"
        ? new Stopped("busy")
        : new Stopped("undoPoint", { backupProblem: problem.data });
    }
    keep({ undo: undo.name });
    report.undoMade?.(undo);

    stage("stopping");
    if (!state.installed) {
      const upload = source.place === "upload" ? source.id : null;
      endServerFor(home, opened, { startedAt: record.startedAt, undo: undo.name, upload });
      return null;
    }
    let result: RestoreResult;
    let restoring = false;
    try {
      if (services) await stopServer(services, service);
      await stopGatewayOf(state.hermes);
      restoring = true;
      result = await restoreOpened(home, opened, { step: stage });
    } catch (error) {
      // Nothing of this installation changed when Hermes refused the backup or another run held
      // the mark; past that the restore stopped partway, and the undo backup goes back.
      const cause = error instanceof BackupError ? error.problem : null;
      if (!restoring || cause === "busy") rmSync(opened.folder, { recursive: true, force: true });
      await start();
      const words = error instanceof Error ? error.message : String(error);
      throw new Stopped(
        cause === "hermes" ? "hermesRefused" : cause === "busy" ? "busy" : "failed",
        {
          changed: restoring && cause !== "hermes" && cause !== "busy",
          undo: undo.name,
          detail: words.trim() || null,
        },
      );
    }
    if (result.memory !== "restored" && result.memory !== "absent")
      report.memoryFailed?.(result.memory);
    const server = await start();
    if (source.place === "upload") rmSync(backupFiles(home).upload(source.id), { force: true });
    return end({
      outcome: "done",
      at: new Date().toISOString(),
      backupAt: manifest.createdAt,
      undo: undo.name,
      hermesNote: result.hermesNote,
      workspaceAside: result.workspaceAside,
      memory: result.memory === "restored" || result.memory === "absent" ? result.memory : "failed",
      server,
    });
  } catch (error) {
    if (error instanceof Stopped) return end(failedRestore(error.problem, error.more));
    const words = error instanceof Error ? error.message : String(error);
    return end(failedRestore("failed", { detail: words.trim() || null }));
  } finally {
    release();
  }
}

/** What `novogent restore --stdin` reads: the backup to restore and its recovery key. */
export const restoreRequestSchema = z.object({
  source: restoreSourceSchema,
  key: z.string().min(1),
});
export type RestoreRequest = z.infer<typeof restoreRequestSchema>;

/** `novogent restore --stdin`: the restore the app asked for, told only through its record. */
export async function restoreAsked(home: string, text: string): Promise<RestoreEnd | null> {
  let request: RestoreRequest;
  try {
    request = restoreRequestSchema.parse(JSON.parse(text));
  } catch {
    // A parser's own message quotes its input, which holds the recovery key.
    throw new Error("Not a restore request.");
  }
  return runRestore(home, request.source, request.key);
}

/**
 * Starts a restore in a process of its own, as `novogent restore --stdin` runs apart from the
 * server it stops, and marks it running in the installation's record before returning, so a second
 * call finds it. The recovery key goes to that process through its input alone: never a command
 * line, an environment or a file. False when the process could not be started.
 */
export function startRestore(home: string, request: RestoreRequest): boolean {
  const layout = layoutOf(home);
  const child = spawn(
    process.execPath,
    [join(packageOf(layout), "bin", "novogent.mjs"), "restore", "--stdin", "--home", layout.home],
    { detached: true, stdio: ["pipe", "ignore", "ignore"], windowsHide: true },
  );
  // A process that fails after it started leaves a record whose process is gone: a lost restore.
  child.once("error", () => undefined);
  child.stdin.once("error", () => undefined);
  if (child.pid === undefined) return false;
  writeRestoreRecord(home, newRestoreRecord(child.pid));
  child.stdin.end(JSON.stringify(request));
  child.unref();
  return true;
}
