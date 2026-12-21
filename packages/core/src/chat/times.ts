/** A pause this long between exchanges gets a time header above the next one. */
export const TIME_GAP_MS = 60 * 60_000;

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/** True when an exchange starting at `next` needs a time header after one that ended at `previous`. */
export function needsTimeHeader(previous: number | null, next: number): boolean {
  if (previous === null) return true;
  return next - previous >= TIME_GAP_MS || !sameDay(new Date(previous), new Date(next));
}

/** Which day a time header names: today, yesterday, a weekday this week, or a date. */
export type DayKind = "today" | "yesterday" | "weekday" | "date" | "dateYear";

export function dayKind(at: number, now: number): DayKind {
  const day = new Date(at);
  const today = new Date(now);
  if (sameDay(day, today)) return "today";
  const yesterday = new Date(now);
  yesterday.setDate(today.getDate() - 1);
  if (sameDay(day, yesterday)) return "yesterday";
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  if (start - at < 6 * 24 * 60 * 60_000) return "weekday";
  return day.getFullYear() === today.getFullYear() ? "date" : "dateYear";
}

/** A time header's two parts in a language: the day ("Today", "Monday", "12 Oct") and the clock. */
export function timeHeader(
  at: number,
  now: number,
  locale: string,
  words: { today: string; yesterday: string },
): { day: string; time: string } {
  const date = new Date(at);
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(date);
  switch (dayKind(at, now)) {
    case "today":
      return { day: words.today, time };
    case "yesterday":
      return { day: words.yesterday, time };
    case "weekday":
      return { day: new Intl.DateTimeFormat(locale, { weekday: "long" }).format(date), time };
    case "date":
      return {
        day: new Intl.DateTimeFormat(locale, {
          weekday: "short",
          day: "numeric",
          month: "short",
        }).format(date),
        time,
      };
    case "dateYear":
      return {
        day: new Intl.DateTimeFormat(locale, {
          day: "numeric",
          month: "short",
          year: "numeric",
        }).format(date),
        time,
      };
  }
}

/** The clock time of a message, for its actions and menus. */
export function messageClock(at: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(
    new Date(at),
  );
}

/** From one clock time to another, never broken over two lines; one time when both read the same. */
export function clockRange(from: number, to: number, locale: string): string {
  // Over midnight `formatRange` would write both dates out.
  const range = sameDay(new Date(from), new Date(to))
    ? new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).formatRange(from, to)
    : `${messageClock(from, locale)}–${messageClock(to, locale)}`;
  return range.replace(/\s*–\s*/, "\u00a0–\u00a0");
}

/** A future moment as a person reads it: the clock today, else the weekday and clock. */
export function untilTime(at: number, now: number, locale: string): string {
  const date = new Date(at);
  const clock = messageClock(at, locale);
  if (sameDay(date, new Date(now))) return clock;
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short" }).format(date);
  return `${weekday} ${clock}`;
}
