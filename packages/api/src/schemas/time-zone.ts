import { z } from "zod";

// The calendar arithmetic of a named time zone, for the server and every client. A client's own
// functions (`reader-clock.ts` in packages/core) put the reader's zone in when none is named.

/** An IANA time zone, such as `Europe/Istanbul`; Hermes refuses one it does not know. */
export const timezoneSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z][\w+-]*(?:\/[\w+-]+)*$/, "An IANA time zone");

const clocks = new Map<string, Intl.DateTimeFormat>();

/** The clock of `zone`; throws a RangeError for a zone this runtime lacks. */
function clockOf(zone: string): Intl.DateTimeFormat {
  const known = clocks.get(zone);
  if (known) return known;
  const clock = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  });
  clocks.set(zone, clock);
  return clock;
}

/** Whether this runtime can tell the time in `zone`. */
export function isZone(zone: string | null | undefined): zone is string {
  if (!zone) return false;
  try {
    clockOf(zone);
    return true;
  } catch {
    return false;
  }
}

/** A date and time as a clock on the wall shows them. */
export interface WallClock {
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
  s: number;
}

/** What the clock of `zone` shows at `at`. */
export function wallClock(at: number, zone: string): WallClock {
  const parts = clockOf(zone).formatToParts(at);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    y: part("year"),
    mo: part("month"),
    d: part("day"),
    h: part("hour") % 24,
    mi: part("minute"),
    s: part("second"),
  };
}

const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = (y: number, mo: number, d: number) => `${y}-${pad(mo)}-${pad(d)}`;

/** The year, month and day of a `YYYY-MM-DD` key. */
export const dayParts = (day: string): [number, number, number] => {
  const [y = 1970, mo = 1, d = 1] = day.split("-").map(Number);
  return [y, mo, d];
};

/** The calendar day of an instant on `zone`'s clock, as `YYYY-MM-DD`. */
export function dayKey(at: number, zone: string): string {
  const c = wallClock(at, zone);
  return keyOf(c.y, c.mo, c.d);
}

/** The key `count` calendar days from `day`. */
export function addDays(day: string, count: number): string {
  const [y, mo, d] = dayParts(day);
  const moved = new Date(Date.UTC(y, mo - 1, d + count));
  return keyOf(moved.getUTCFullYear(), moved.getUTCMonth() + 1, moved.getUTCDate());
}

/** The weekday of a day key, 0 for Sunday. */
export function weekdayOf(day: string): number {
  const [y, mo, d] = dayParts(day);
  return new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
}

/** The instant a wall-clock time on `zone`'s clock happens (the later one in a clock change's gap). */
export function zonedInstant(
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  zone: string,
): number {
  const wanted = Date.UTC(y, mo - 1, d, h, mi);
  let at = wanted;
  for (let pass = 0; pass < 2; pass += 1) {
    const c = wallClock(at, zone);
    at += wanted - Date.UTC(c.y, c.mo - 1, c.d, c.h, c.mi);
  }
  return at;
}

/** The instant `day` (a `YYYY-MM-DD` key) starts on `zone`'s clock, or `hour` on that day. */
export function dayStart(day: string, zone: string, hour = 0): number {
  const [y, mo, d] = dayParts(day);
  return zonedInstant(y, mo, d, hour, 0, zone);
}

/** When the week of `now` began on `zone`'s clock: Monday at midnight. */
export function weekStart(now: number, zone: string): number {
  const today = dayKey(now, zone);
  return dayStart(addDays(today, -((weekdayOf(today) + 6) % 7)), zone);
}

/** The week `weeks` on from the one that began at `start`, by the calendar for clock changes. */
export const weekFrom = (start: number, weeks: number, zone: string): number =>
  dayStart(addDays(dayKey(start, zone), 7 * weeks), zone);
