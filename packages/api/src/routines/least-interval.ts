import { cronFields } from "../schemas/cron-line";
import type { Schedule } from "../schemas/routines";

/** How often a Bot may have a model started by a routine it sets. A person's own choice is free. */
const LEAST_MINUTES = 15;
const DAY_MINUTES = 24 * 60;

export const TOO_OFTEN = `A Bot sets a routine to run no more often than every ${LEAST_MINUTES} minutes, because each run costs model use. To notice something sooner, let the runs look without a model: watch a page with \`watch\`, or have an owner set a check (\`routines.setCheck\`) first and shorten the interval then. A person can choose a shorter interval on the routine's page.`;

/** The shortest time between two runs, in minutes; infinite for one run and for a line nobody reads. */
export function shortestGap(when: Schedule): number {
  if (when.kind === "every") return when.minutes;
  if (when.kind !== "cron") return Number.POSITIVE_INFINITY;
  const fields = cronFields(when.line);
  if (!fields) return Number.POSITIVE_INFINITY;
  const times = fields.hours.flatMap((hour) => fields.minutes.map((minute) => hour * 60 + minute));
  // The last run of a day is followed by the first of the next.
  const next = [...times.slice(1), (times[0] ?? 0) + DAY_MINUTES];
  return Math.min(...times.map((time, at) => (next[at] ?? DAY_MINUTES) - time));
}

interface Rhythm {
  when: Schedule;
  /** Whether something without a model decides if a run wakes the Bot. */
  gated: boolean;
}

/** Whether a Bot asks for more model runs than it may; what a routine already did stays as it is. */
export function runsTooOften(wanted: Rhythm, before: Rhythm | null): boolean {
  const gap = shortestGap(wanted.when);
  if (wanted.gated || gap >= LEAST_MINUTES) return false;
  return !before || before.gated || gap < shortestGap(before.when);
}
