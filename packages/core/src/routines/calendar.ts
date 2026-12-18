import type { Routine } from "@novogent/api/schemas/routines";

import { deviceZone, firstWeekday, wallClock } from "./words.ts";

// Routines on a calendar: the days a day, week or month view covers on the reader's clock, and the
// runs each routine has ahead in them. Only what is ahead shows: an earlier time today may not have
// run (a pause, a stopped scheduler), and the runs list on a routine's page says what did.

export type CalendarSpan = "day" | "week" | "month";

/** One run ahead, at an instant. */
export interface CalendarRun {
  routineId: string;
  botId: string;
  at: number;
}

/** A routine that runs too often to show each run (under an hour apart): one line per day. */
export interface CalendarRepeat {
  routineId: string;
  botId: string;
  minutes: number;
  /** Its next run; days before this one do not show it. */
  from: number;
}

export interface CalendarDay {
  /** `2026-12-02` on the reader's clock. */
  key: string;
  /** The instant the day starts on the reader's clock. */
  start: number;
  /** In the month view, a day of the month shown, rather than one filling its first or last week. */
  inMonth: boolean;
}

const DAY = 86_400_000;
const HOUR = 3_600_000;
// A month of a routine every hour is about 750 runs; the rest of a routine's runs past this are
// not drawn rather than freezing a phone.
const RUNS_PER_ROUTINE = 1000;

const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = (y: number, mo: number, d: number) => `${y}-${pad(mo)}-${pad(d)}`;

/** The reader's calendar day of an instant, as `YYYY-MM-DD`. */
export function dayKey(at: number, zone?: string): string {
  const c = wallClock(at, zone);
  return keyOf(c.y, c.mo, c.d);
}

/** The instant a wall-clock time on `zone`'s clock happens (the later one in a clock change's gap). */
export function zonedInstant(
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  zone?: string,
): number {
  const wanted = Date.UTC(y, mo - 1, d, h, mi);
  let at = wanted;
  for (let pass = 0; pass < 2; pass += 1) {
    const c = wallClock(at, zone);
    at += wanted - Date.UTC(c.y, c.mo - 1, c.d, c.h, c.mi);
  }
  return at;
}

/** The instant `day` (a `YYYY-MM-DD` key) starts on `zone`'s clock. */
export function dayStart(day: string, zone?: string): number {
  const [y = 1970, mo = 1, d = 1] = day.split("-").map(Number);
  return zonedInstant(y, mo, d, 0, 0, zone);
}

/** The key `count` calendar days from `day`. */
export function addDays(day: string, count: number): string {
  const [y = 1970, mo = 1, d = 1] = day.split("-").map(Number);
  const moved = new Date(Date.UTC(y, mo - 1, d + count));
  return keyOf(moved.getUTCFullYear(), moved.getUTCMonth() + 1, moved.getUTCDate());
}

/** The key one span before or after `day`: the day, the week or the same day of the month. */
export function stepSpan(day: string, span: CalendarSpan, direction: 1 | -1): string {
  if (span === "day") return addDays(day, direction);
  if (span === "week") return addDays(day, 7 * direction);
  const [y = 1970, mo = 1] = day.split("-").map(Number);
  const moved = new Date(Date.UTC(y, mo - 1 + direction, 1));
  return keyOf(moved.getUTCFullYear(), moved.getUTCMonth() + 1, 1);
}

const weekdayOf = (day: string) => {
  const [y = 1970, mo = 1, d = 1] = day.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
};

/**
 * The days a span around `day` shows: the day itself, its week from the language's first weekday,
 * or its month as whole weeks.
 */
export function spanDays(
  day: string,
  span: CalendarSpan,
  locale: string,
  zone?: string,
): CalendarDay[] {
  const first = firstWeekday(locale);
  const weekStart = (key: string) => addDays(key, -((weekdayOf(key) - first + 7) % 7));
  const make = (key: string, inMonth = true): CalendarDay => ({
    key,
    start: dayStart(key, zone),
    inMonth,
  });
  if (span === "day") return [make(day)];
  if (span === "week") {
    const start = weekStart(day);
    return Array.from({ length: 7 }, (_, i) => make(addDays(start, i)));
  }
  const month = day.slice(0, 7);
  const start = weekStart(`${month}-01`);
  const days: CalendarDay[] = [];
  for (let key = start; ; key = addDays(key, 1)) {
    if (days.length % 7 === 0 && days.length > 0 && key.slice(0, 7) > month) break;
    days.push(make(key, key.slice(0, 7) === month));
  }
  return days;
}

/** The runs ahead of a routine between `from` and `to`, and its line when it runs too often to list. */
export function routineRuns(
  routine: Pick<Routine, "id" | "botId" | "schedule" | "timezone" | "status" | "nextRunAt">,
  from: number,
  to: number,
  now: number,
): { runs: number[]; repeat: CalendarRepeat | null } {
  const none = { runs: [], repeat: null };
  if (routine.status !== "on") return none;
  const start = Math.max(from, now);
  const { schedule, nextRunAt } = routine;
  const within = (at: number) => at >= start && at < to;
  switch (schedule.kind) {
    case "once":
      return { runs: within(schedule.at) ? [schedule.at] : [], repeat: null };
    case "other":
      return { runs: nextRunAt !== null && within(nextRunAt) ? [nextRunAt] : [], repeat: null };
    case "every": {
      if (nextRunAt === null) return none;
      const step = schedule.minutes * 60_000;
      if (schedule.minutes < 60) {
        return nextRunAt < to
          ? {
              runs: [],
              repeat: {
                routineId: routine.id,
                botId: routine.botId,
                minutes: schedule.minutes,
                from: nextRunAt,
              },
            }
          : none;
      }
      const runs: number[] = [];
      let at = nextRunAt + Math.max(0, Math.ceil((start - nextRunAt) / step)) * step;
      for (; at < to && runs.length < RUNS_PER_ROUTINE; at += step) runs.push(at);
      return { runs, repeat: null };
    }
    case "time":
      return { runs: timeRuns(schedule, routine, start, to), repeat: null };
  }
}

/**
 * When a routine runs next: Hermes's next run, or for a paused routine, which has none, the first
 * time its schedule fires after `now`, as if resumed now (a one-off's own time, even once passed).
 * Null for a routine that is done or a paused schedule in Hermes's own words.
 */
export function nextRun(
  routine: Pick<Routine, "schedule" | "timezone" | "status" | "nextRunAt">,
  now: number,
): number | null {
  if (routine.nextRunAt !== null || routine.status !== "paused") return routine.nextRunAt;
  const { schedule } = routine;
  switch (schedule.kind) {
    case "once":
      return schedule.at;
    case "every":
      return now + schedule.minutes * 60_000;
    case "time": {
      // Every day the schedule names comes within a week. With no next run to read the Bot's clock
      // from, a routine without its own zone is read on the reader's.
      const clock = { timezone: validZone(routine.timezone) ?? deviceZone(), nextRunAt: null };
      return timeRuns(schedule, clock, now, now + 8 * DAY)[0] ?? null;
    }
    case "other":
      return null;
  }
}

function timeRuns(
  schedule: Extract<Routine["schedule"], { kind: "time" }>,
  routine: Pick<Routine, "timezone" | "nextRunAt">,
  start: number,
  to: number,
): number[] {
  const days = new Set<number>(schedule.days);
  const zone = validZone(routine.timezone);
  // Without its own zone the routine keeps the Bot's, which only its next run shows: the clock is
  // that many hours from UTC (a clock change inside the span moves later runs by its hour).
  const offset = zone === null ? offsetFrom(schedule, routine.nextRunAt) : null;
  if (zone === null && offset === null) return [];
  const at = (day: string) => {
    const [y = 1970, mo = 1, d = 1] = day.split("-").map(Number);
    return offset === null
      ? zonedInstant(y, mo, d, schedule.hour, schedule.minute, zone ?? undefined)
      : Date.UTC(y, mo - 1, d, schedule.hour, schedule.minute) - offset;
  };
  const clockDay = (instant: number) =>
    offset === null ? dayKey(instant, zone ?? undefined) : dayKey(instant + offset, "UTC");
  const runs: number[] = [];
  for (
    let day = addDays(clockDay(start), -1);
    day <= clockDay(to) && runs.length < RUNS_PER_ROUTINE;
    day = addDays(day, 1)
  ) {
    if (!days.has(weekdayOf(day))) continue;
    const instant = at(day);
    if (instant >= start && instant < to) runs.push(instant);
  }
  return runs;
}

function validZone(zone: string | null): string | null {
  if (!zone) return null;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return zone;
  } catch {
    return null;
  }
}

/** How far the Bot's clock is ahead of UTC, read from a next run that shows the schedule's time. */
function offsetFrom(
  schedule: { hour: number; minute: number },
  nextRunAt: number | null,
): number | null {
  if (nextRunAt === null) return null;
  const wanted = (schedule.hour * 60 + schedule.minute) * 60_000;
  let offset = (wanted - (((nextRunAt % DAY) + DAY) % DAY)) % DAY;
  if (offset > 14 * HOUR) offset -= DAY;
  if (offset < -12 * HOUR) offset += DAY;
  return offset;
}

/** Every run ahead in the span, earliest first, and the routines too frequent to list. */
export function calendarOf(
  routines: readonly Pick<
    Routine,
    "id" | "botId" | "schedule" | "timezone" | "status" | "nextRunAt"
  >[],
  from: number,
  to: number,
  now: number,
): { runs: CalendarRun[]; repeats: CalendarRepeat[] } {
  const runs: CalendarRun[] = [];
  const repeats: CalendarRepeat[] = [];
  for (const routine of routines) {
    const found = routineRuns(routine, from, to, now);
    for (const at of found.runs) runs.push({ routineId: routine.id, botId: routine.botId, at });
    if (found.repeat) repeats.push(found.repeat);
  }
  runs.sort((a, b) => a.at - b.at);
  return { runs, repeats };
}
