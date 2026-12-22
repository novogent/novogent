// The clock of the person reading. Every time Novogent shows, and every time a person types, is on
// it: their own time zone when they chose one, the device's otherwise. The app sets it once, from
// the person's account; formats made here follow a later change by themselves, and what already
// stands on screen is drawn again by `onReaderZone`. A time on another clock (a routine's own zone,
// the server's month) names its zone.

/** Whether this runtime can tell the time in `zone`. */
export function isZone(zone: string | null | undefined): zone is string {
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The device's time zone; UTC when the runtime cannot say. */
export function deviceZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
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

/**
 * `Intl.DateTimeFormat` on the reader's clock, or on `options.timeZone` when it names one. One
 * format is made per language and options, and it follows the reader's clock when that moves.
 */
export function dateFormat(locale: string, options: Intl.DateTimeFormatOptions): DateFormat {
  const key = `${locale} ${JSON.stringify(options)}`;
  const known = formats.get(key);
  if (known) return known;
  let made: { zone: string; intl: Intl.DateTimeFormat } | null = null;
  const intl = () => {
    const zone = options.timeZone ?? readerZone();
    if (made?.zone !== zone)
      made = { zone, intl: new Intl.DateTimeFormat(locale, { ...options, timeZone: zone }) };
    return made.intl;
  };
  const format: DateFormat = {
    format: (at) => intl().format(at),
    formatRange: (from, to) => intl().formatRange(from, to),
  };
  formats.set(key, format);
  return format;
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

const clocks = new Map<string, Intl.DateTimeFormat>();

/** What the clock of `zone` (the reader's when none is given, or an unknown one) shows at `at`. */
export function wallClock(at: number, zone: string = readerZone()): WallClock {
  let clock = clocks.get(zone);
  if (!clock) {
    clock = new Intl.DateTimeFormat("en-US", {
      timeZone: isZone(zone) ? zone : readerZone(),
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    if (isZone(zone)) clocks.set(zone, clock);
  }
  const parts = clock.formatToParts(at);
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
const partsOf = (day: string): [number, number, number] => {
  const [y = 1970, mo = 1, d = 1] = day.split("-").map(Number);
  return [y, mo, d];
};

/** The calendar day of an instant on `zone`'s clock (the reader's by default), as `YYYY-MM-DD`. */
export function dayKey(at: number, zone?: string): string {
  const c = wallClock(at, zone);
  return keyOf(c.y, c.mo, c.d);
}

/** The key `count` calendar days from `day`. */
export function addDays(day: string, count: number): string {
  const [y, mo, d] = partsOf(day);
  const moved = new Date(Date.UTC(y, mo - 1, d + count));
  return keyOf(moved.getUTCFullYear(), moved.getUTCMonth() + 1, moved.getUTCDate());
}

/** The weekday of a day key, 0 for Sunday. */
export function weekdayOf(day: string): number {
  const [y, mo, d] = partsOf(day);
  return new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
}

/** How many calendar days after `from` the day `to` is. */
export const daysApart = (from: string, to: string): number =>
  Math.round((Date.UTC(...utc(to)) - Date.UTC(...utc(from))) / 86_400_000);
const utc = (day: string): [number, number, number] => {
  const [y, mo, d] = partsOf(day);
  return [y, mo - 1, d];
};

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

/** The instant `day` (a `YYYY-MM-DD` key) starts on `zone`'s clock, or `hour` on that day. */
export function dayStart(day: string, zone?: string, hour = 0): number {
  const [y, mo, d] = partsOf(day);
  return zonedInstant(y, mo, d, hour, 0, zone);
}

/** The instant the reader's day of `now` started. */
export const startOfToday = (now: number): number => dayStart(dayKey(now));
