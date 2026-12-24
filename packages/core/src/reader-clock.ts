import * as zones from "@novogent/api/schemas/time-zone";
import { addDays, isZone, weekdayOf, type WallClock } from "@novogent/api/schemas/time-zone";

// The clock of the person reading. Every time Novogent shows, and every time a person types, is on
// it: their own time zone when they chose one, the device's otherwise. The app sets it once, from
// the person's account; formats made here follow a later change by themselves, and what already
// stands on screen is drawn again by `onReaderZone`. A time on another clock (a routine's own zone,
// the server's month) names its zone.

export { addDays, isZone, weekdayOf, type WallClock };

/** The device's time zone; UTC when the runtime cannot say. */
export function deviceZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/**
 * The day and minute the device's own clock shows at `date`. Only for a control of the system, which
 * is handed and hands back a time on that clock whatever zone the person reads in.
 */
export function deviceClock(date: Date): { day: string; minutes: number } {
  const two = (part: number) => String(part).padStart(2, "0");
  return {
    day: `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`,
    minutes: date.getHours() * 60 + date.getMinutes(),
  };
}

let reader: string | null = null;
const listeners = new Set<() => void>();

/** The time zone the person reads and types times in. */
export const readerZone = (): string => (reader ??= deviceZone());

/** Moves the reader's clock to `zone`, or to the device's for null or a zone this runtime lacks. */
export function setReaderZone(zone: string | null): void {
  const next = isZone(zone) ? zone : deviceZone();
  if (next === readerZone()) return;
  reader = next;
  for (const listener of listeners) listener();
}

/** Calls `listener` after the reader's clock moved; returns how to stop. */
export function onReaderZone(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** A date format on the reader's clock. */
export interface DateFormat {
  format: (at: number | Date) => string;
  formatRange: (from: number | Date, to: number | Date) => string;
}

const formats = new Map<string, DateFormat>();

/** A clock time reads the same everywhere: "03:05" where the day has 24 hours, "3:05 AM" where it has 12. */
const clockHour = (locale: string): "numeric" | "2-digit" =>
  new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions().hour12
    ? "numeric"
    : "2-digit";

/**
 * `Intl.DateTimeFormat` on the reader's clock, or on `options.timeZone` when it names one. One
 * format is made per language and options, and it follows the reader's clock when that moves.
 * Months are Gregorian in every language, as routines, budgets and the month grids count them;
 * `Intl` alone would name them after the Iranian calendar in Persian.
 */
export function dateFormat(locale: string, options: Intl.DateTimeFormatOptions): DateFormat {
  const key = `${locale} ${JSON.stringify(options)}`;
  const known = formats.get(key);
  if (known) return known;
  let made: { zone: string; intl: Intl.DateTimeFormat } | null = null;
  const intl = () => {
    const zone = options.timeZone ?? readerZone();
    if (made?.zone !== zone)
      made = {
        zone,
        intl: new Intl.DateTimeFormat(locale, {
          calendar: "gregory",
          ...options,
          ...(options.hour && options.minute ? { hour: clockHour(locale) } : {}),
          timeZone: zone,
        }),
      };
    return made.intl;
  };
  const format: DateFormat = {
    format: (at) => intl().format(at),
    // hermes-engine's Intl has no formatRange.
    formatRange: (from, to) =>
      typeof intl().formatRange === "function"
        ? intl().formatRange(from, to)
        : intl().format(from) === intl().format(to)
          ? intl().format(from)
          : `${intl().format(from)} – ${intl().format(to)}`,
  };
  formats.set(key, format);
  return format;
}

const zoneOf = (zone: string | undefined): string => (isZone(zone) ? zone : readerZone());

/** What the clock of `zone` (the reader's when none is given, or an unknown one) shows at `at`. */
export const wallClock = (at: number, zone?: string): WallClock =>
  zones.wallClock(at, zoneOf(zone));

/** The calendar day of an instant on `zone`'s clock (the reader's by default), as `YYYY-MM-DD`. */
export const dayKey = (at: number, zone?: string): string => zones.dayKey(at, zoneOf(zone));

/** How many calendar days after `from` the day `to` is. */
export const daysApart = (from: string, to: string): number =>
  Math.round((Date.UTC(...utc(to)) - Date.UTC(...utc(from))) / 86_400_000);
const utc = (day: string): [number, number, number] => {
  const [y, mo, d] = zones.dayParts(day);
  return [y, mo - 1, d];
};

/** The instant a wall-clock time on `zone`'s clock (the reader's by default) happens. */
export const zonedInstant = (
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  zone?: string,
): number => zones.zonedInstant(y, mo, d, h, mi, zoneOf(zone));

/** The instant `day` (a `YYYY-MM-DD` key) starts on `zone`'s clock, or `hour` on that day. */
export const dayStart = (day: string, zone?: string, hour = 0): number =>
  zones.dayStart(day, zoneOf(zone), hour);

/** The instant the reader's day of `now` started. */
export const startOfToday = (now: number): number => dayStart(dayKey(now));
