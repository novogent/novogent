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

// The backup this server runs, on the owner's schedule or when the owner asks: one at a time, its
// state outliving the page that started it, as memory's setup does (memory/host.ts).

let step: BackupStep | null = null;
const listeners = new Set<(event: BackupEvent) => void>();

function tell(event: BackupEvent): void {
  step = event.type === "step" ? event.step : null;
  for (const listener of listeners) listener(event);
}

/** The step the backup running now is at, or null. */
export const runningStep = (): BackupStep | null => step;

function backupPeers(installations?: CompanyHermes): FindPeer {
  return (id) => {
    const owner = installations?.destination(id);
    return owner && "capture" in owner ? owner : undefined;
  };
}

async function run(
  home: string,
  log: (line: string) => void,
  installations?: CompanyHermes,
): Promise<void> {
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
  }
}

/** Starts a backup unless one runs; marked running before the first await, so a second caller follows it. */
export function startBackup(
  home: string,
  log: (line: string) => void,
  installations?: CompanyHermes,
): void {
  if (step) return;
  tell({ type: "step", step: "hermes" });
  void run(home, log, installations);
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
    listeners.add(listener);
    if (step) listener({ type: "step", step });
    else startBackup(home, logError, installations);
    return () => listeners.delete(listener);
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
 * the stop. A folder without an installation (a container's) schedules nothing.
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
