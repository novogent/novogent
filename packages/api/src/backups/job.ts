import {
  BackupError,
  backupProblemSchema,
  canBackUp,
  listenForBackup,
  type FindPeer,
  dueAt,
  readBackupSettings,
  runBackup,
} from "@novogent/installer/backup";

import type { CompanyHermes } from "../company/installations";
import { streamFrom } from "../live/stream";
import type { BackupEvent, BackupStep } from "../schemas/backups";

// Scheduled and manual runs share one job per installation. A job outlives its subscribers.
interface BackupJob {
  step: BackupStep;
  listeners: Set<(event: BackupEvent) => void>;
}

const jobs = new Map<string, BackupJob>();

/** The current step of this installation's backup, or null. */
export const runningStep = (home: string): BackupStep | null => jobs.get(home)?.step ?? null;

function backupPeers(installations?: CompanyHermes): FindPeer {
  return (id) => {
    const owner = installations?.destination(id);
    return owner && "capture" in owner ? owner : undefined;
  };
}

async function run(
  home: string,
  job: BackupJob,
  log: (line: string) => void,
  installations?: CompanyHermes,
): Promise<void> {
  const tell = (event: BackupEvent) => {
    if (event.type === "step") job.step = event.step;
    for (const listener of job.listeners) listener(event);
  };
  try {
    const { last, notes } = await runBackup(home, {
      peer: backupPeers(installations),
      step: (next) => tell({ type: "step", step: next }),
    });
    for (const note of notes) log(`Backup copy failed: ${note}`);
    tell({ type: "done", last });
  } catch (error) {
    log(`Backup failed: ${error instanceof Error ? error.message : String(error)}`);
    const problem = backupProblemSchema.safeParse(error instanceof BackupError && error.problem);
    tell({ type: "failed", problem: problem.success ? problem.data : "archive" });
  } finally {
    jobs.delete(home);
  }
}

/** Starts a backup or joins the one already running in this installation. */
export function startBackup(
  home: string,
  log: (line: string) => void,
  installations?: CompanyHermes,
  listener?: (event: BackupEvent) => void,
): void {
  const current = jobs.get(home);
  const job: BackupJob = current ?? { step: "hermes", listeners: new Set() };
  if (listener) {
    job.listeners.add(listener);
    listener({ type: "step", step: job.step });
  }
  if (current) return;
  jobs.set(home, job);
  void run(home, job, log, installations);
}

// @allow-console
const logError = (line: string) => console.error(line);

/**
 * Starts a backup unless one runs, and yields its events from now on, starting with the step it
 * is at. A person who leaves stops only the events: the backup goes on.
 */
export async function* followBackup(
  home: string,
  signal: AbortSignal | undefined,
  installations?: CompanyHermes,
): AsyncGenerator<BackupEvent> {
  const events = streamFrom<BackupEvent>((listener) => {
    startBackup(home, logError, installations, listener);
    return () => jobs.get(home)?.listeners.delete(listener);
  }, signal);
  for await (const event of events) {
    yield event;
    if (event.type !== "step") return;
  }
}

/**
 * When the next scheduled backup runs: now when the schedule fired since the last backup (the
 * server was off then, or backups were just turned on), else its next run; null while off.
 */
export function nextBackup(home: string, now = new Date()): Date | null {
  const settings = readBackupSettings(home);
  if (!settings.on || !settings.recipient) return null;
  return dueAt(settings.schedule, settings.last ? new Date(settings.last.at) : null, now);
}

/**
 * Checks every minute, the schedule's finest step, whether a backup is due and runs it; returns
 * the stop. A server that cannot tell where its company's data is (development) schedules nothing.
 */
export function scheduleBackups(
  home: string,
  log: (line: string) => void,
  installations?: CompanyHermes,
): () => void {
  if (!canBackUp(home)) return () => undefined;
  const stop = installations ? listenForBackup(home, backupPeers(installations)) : undefined;
  const check = () => {
    try {
      const next = nextBackup(home);
      if (next && next <= new Date()) startBackup(home, log, installations);
    } catch (error) {
      log(`Backup settings unreadable: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  // The first check waits for the server's own start; a backup copies the whole company.
  const first = setTimeout(check, 2 * 60_000);
  const every = setInterval(check, 60_000);
  first.unref();
  every.unref();
  return () => {
    stop?.();
    clearTimeout(first);
    clearInterval(every);
  };
}
