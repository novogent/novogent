import { dateFormat, dayKey, daysApart, wallClock } from "../reader-clock.ts";

/** A pause this long between exchanges gets a time header above the next one. */
export const TIME_GAP_MS = 60 * 60_000;

const sameDay = (a: number, b: number) => dayKey(a) === dayKey(b);

/** True when an exchange starting at `next` needs a time header after one that ended at `previous`. */
export function needsTimeHeader(previous: number | null, next: number): boolean {
  if (previous === null) return true;
  return next - previous >= TIME_GAP_MS || !sameDay(previous, next);
}

/** Which day a time header names: today, yesterday, a weekday this week, or a date. */
export type DayKind = "today" | "yesterday" | "weekday" | "date" | "dateYear";

export function dayKind(at: number, now: number): DayKind {
  const days = daysApart(dayKey(at), dayKey(now));
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return "weekday";
  return wallClock(at).y === wallClock(now).y ? "date" : "dateYear";
}

/** A time header's two parts in a language: the day ("Today", "Monday", "12 Oct") and the clock. */
export function timeHeader(
  at: number,
  now: number,
  locale: string,
  words: { today: string; yesterday: string },
): { day: string; time: string } {
  const time = messageClock(at, locale);
  switch (dayKind(at, now)) {
    case "today":
      return { day: words.today, time };
    case "yesterday":
      return { day: words.yesterday, time };
    case "weekday":
      return { day: dateFormat(locale, { weekday: "long" }).format(at), time };
    case "date":
      return {
        day: dateFormat(locale, { weekday: "short", day: "numeric", month: "short" }).format(at),
        time,
      };
    case "dateYear":
      return {
        day: dateFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(at),
        time,
      };
  }
}

/** The clock time of a message, for its actions and menus. */
export function messageClock(at: number, locale: string): string {
  return dateFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(at);
}

/** From one clock time to another, never broken over two lines; one time when both read the same. */
export function clockRange(from: number, to: number, locale: string): string {
  // Over midnight `formatRange` would write both dates out.
  const range = sameDay(from, to)
    ? dateFormat(locale, { hour: "2-digit", minute: "2-digit" }).formatRange(from, to)
    : `${messageClock(from, locale)}–${messageClock(to, locale)}`;
  return range.replace(/\s*–\s*/, "\u00a0–\u00a0");
}

/** A future moment as a person reads it: the clock today, else the weekday or the date and clock. */
export function untilTime(at: number, now: number, locale: string): string {
  const clock = messageClock(at, locale);
  if (sameDay(at, now)) return clock;
  const week = Math.abs(daysApart(dayKey(at), dayKey(now))) < 7;
  const day = dateFormat(locale, week ? { weekday: "short" } : { day: "numeric", month: "short" });
  return `${day.format(at)} ${clock}`;
}
