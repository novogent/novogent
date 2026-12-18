import { Cron } from "croner";

// When backups run: a cron pattern the owner sets, read on the server's own clock. The one module
// that imports croner, so replacing it is one change.

/** Every night at 04:00 server time, when a company's machine is usually idle. */
export const DEFAULT_SCHEDULE = "0 4 * * *";

/**
 * A five-field pattern (minute, hour, day of the month, month, day of the week, or a nickname such
 * as `@daily`); null when it is not one. Seconds are refused: a backup copies the whole company.
 */
function cronOf(schedule: string): Cron | null {
  try {
    return new Cron(schedule.trim(), { paused: true, mode: "5-part" });
  } catch {
    return null;
  }
}

/** The next `count` times the schedule fires after `from`; empty for a pattern that never fires. */
export function scheduleRuns(schedule: string, count: number, from = new Date()): Date[] {
  return cronOf(schedule)?.nextRuns(count, from) ?? [];
}

/** A pattern that parses and fires at least once more. */
export const isSchedule = (schedule: string): boolean => scheduleRuns(schedule, 1).length > 0;

/**
 * When the scheduled backup is due: now when the schedule fired since the last backup (the server
 * was off then, or the schedule changed) or none ran yet, else its next run; null when it never runs.
 */
export function dueAt(schedule: string, last: Date | null, now = new Date()): Date | null {
  if (!last) return now;
  const [next] = scheduleRuns(schedule, 1, last);
  if (!next) return null;
  return next <= now ? now : next;
}
