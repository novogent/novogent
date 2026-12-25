import type { Routine, Schedule, Weekday, When } from "@novogent/api/schemas/routines";

import { dateFormat, dayKey, daysApart, isZone, readerZone, wallClock } from "../reader-clock.ts";
import { firingOf, isClocked, type Clocked } from "./clocked.ts";
import { describeStart, type StartWordKey } from "./starts.ts";

// A routine's schedule, next run and last run in a person's words. The sentences live in
// `packages/i18n` (group `routines`); the caller passes its translator as `say`, and this module
// picks the sentence and fills it with times, days and dates formatted for the language.

/** Every sentence this module builds on. */
export type RoutineWordKey =
  | StartWordKey
  | "routines.when.everyDayAt"
  | "routines.when.weekdaysAt"
  | "routines.when.weekendsAt"
  | "routines.when.dayAt"
  | "routines.when.daysAt"
  | "routines.when.everyHours"
  | "routines.when.everyMinutes"
  | "routines.when.onceAt"
  | "routines.when.moreTimes"
  | "routines.when.monthDayAt"
  | "routines.when.monthEndAt"
  | "routines.when.yearDayAt"
  | "routines.when.custom"
  | "routines.when.other"
  | "routines.when.inZone"
  | "routines.when.onBotClock"
  | "routines.moment.today"
  | "routines.moment.tomorrow"
  | "routines.moment.yesterday"
  | "routines.moment.dayAt";

/** The translator a screen passes in: i18next's `t`, narrowed to these sentences. */
export type Say = (key: RoutineWordKey, values?: Record<string, string | number>) => string;

export interface Wording {
  say: Say;
  /** The interface language (`tr`, `en`). */
  locale: string;

  now?: number;
}

export const EVERY_DAY: readonly Weekday[] = [0, 1, 2, 3, 4, 5, 6];
export const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5];
export const WEEKENDS: readonly Weekday[] = [0, 6];

/** Days without repeats, Sunday first, as cron counts them. */
export const normalizeDays = (days: readonly number[]): Weekday[] =>
  [...new Set(days.map((d) => (((d % 7) + 7) % 7) as Weekday))].sort((a, b) => a - b);

const same = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((d, i) => d === b[i]);

export function dayPreset(days: readonly number[]): "everyday" | "weekdays" | "weekends" | null {
  const d = normalizeDays(days);
  if (same(d, EVERY_DAY)) return "everyday";
  if (same(d, WEEKDAYS)) return "weekdays";
  if (same(d, WEEKENDS)) return "weekends";
  return null;
}

/** The first day of the week where the language is spoken: Monday in Turkey, Sunday in the US. */
export function firstWeekday(locale: string): Weekday {
  try {
    const info = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number };
      weekInfo?: { firstDay: number };
    };
    const first = (info.getWeekInfo?.() ?? info.weekInfo)?.firstDay;
    if (first) return (first % 7) as Weekday;
  } catch {
    // An engine without week data: the language alone decides below.
  }
  return locale.toLowerCase().startsWith("en") ? 0 : 1;
}

/** The seven days in the order a calendar in this language shows them. */
export const weekOrder = (locale: string): Weekday[] => {
  const first = firstWeekday(locale);
  return EVERY_DAY.map((_, i) => ((first + i) % 7) as Weekday);
};

// 2000-01-02 was a Sunday, so day d is 2 + d January 2000 (UTC, to keep the weekday exact).
const dayDate = (day: number) => Date.UTC(2000, 0, 2 + day, 12);

export function weekdayName(
  day: number,
  locale: string,
  width: "long" | "short" | "narrow" = "long",
) {
  return new Intl.DateTimeFormat(locale, { weekday: width, timeZone: "UTC" }).format(dayDate(day));
}

function listOf(items: string[], locale: string) {
  try {
    return new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(items);
  } catch {
    return items.join(", ");
  }
}

/** The items as a choice between them: "a, b or c". */
export function eitherOf(items: readonly string[], locale: string): string {
  try {
    return new Intl.ListFormat(locale, { style: "long", type: "disjunction" }).format(items);
  } catch {
    return items.join(", ");
  }
}

/** Whether the language reads the clock in two halves of 12 hours ("8:30 AM") rather than 24. */
export function twelveHourClock(locale: string): boolean {
  return (
    new Intl.DateTimeFormat(locale, { hour: "numeric", timeZone: "UTC" })
      .resolvedOptions()
      .hourCycle?.startsWith("h1") ?? false
  );
}

/** A clock in the language's style: "8:30 AM" on a 12-hour clock, "08:30" on a 24-hour one. */
function timeFormat(locale: string, zone: { timeZone?: string } = {}) {
  return dateFormat(locale, {
    hour: twelveHourClock(locale) ? "numeric" : "2-digit",
    minute: "2-digit",
    ...zone,
  });
}

/** A time of day as the language writes it: "8:30 AM", "08:30". */
function clockTime(hour: number, minute: number, locale: string) {
  return timeFormat(locale, { timeZone: "UTC" }).format(Date.UTC(2000, 0, 3, hour, minute));
}

/** The city an IANA zone is named after: "New York" for `America/New_York`. */
export const zoneCity = (zone: string): string =>
  (zone.split("/").pop() ?? zone).replace(/_/g, " ");

/**
 * A city name for `zone` when it keeps a different time from the reader's at this moment, so a
 * time on its clock says whose clock it is; "" when they agree.
 */
export function zoneLabel(zone: string | null | undefined, now: number): string {
  if (!isZone(zone) || zone === readerZone()) return "";
  const theirs = wallClock(now, zone);
  const mine = wallClock(now);
  return theirs.h === mine.h && theirs.mi === mine.mi && theirs.d === mine.d ? "" : zoneCity(zone);
}

/** Whose clock a routine's time is on when it is not the reader's: a city's, or its Bot's own. */
export type OtherClock = { city: string } | "bot" | null;

/**
 * Whose clock a routine's schedule is on, null when the reader's shows the same. A routine without
 * a zone keeps its Bot's, which only its next run shows.
 */
export function routineClock(
  { schedule, timezone, nextRunAt }: Pick<Routine, "schedule" | "timezone" | "nextRunAt">,
  now: number,
): OtherClock {
  if (!isClocked(schedule)) return null;
  if (timezone) {
    const city = zoneLabel(timezone, now);
    return city ? { city } : null;
  }
  return nextRunAt !== null && showsTime(nextRunAt, schedule) ? null : "bot";
}

/** Whether the reader's clock shows one of the schedule's own times at `at`. */
const showsTime = (at: number, schedule: Clocked) => {
  const clock = wallClock(at);
  return firingOf(schedule).times.includes(clock.h * 60 + clock.mi);
};

/**
 * What starts a routine in words: what it waits for, or its schedule with whose clock it is on when
 * that is not the reader's.
 */
export const describeSchedule = (
  routine: Pick<Routine, "schedule" | "timezone" | "nextRunAt"> &
    Partial<Pick<Routine, "startsWhen" | "watch">>,
  words: Wording,
): string =>
  describeStart(routine, words.say, (items) => eitherOf(items, words.locale)) ??
  describeWhen(routine.schedule, words, routineClock(routine, words.now ?? Date.now()));

// A longer list of times names its first few and counts the rest.
const TIMES_SHOWN = 6;
const TIMES_BEFORE_REST = 3;

/** Chosen days of the week with the time or times said for them. */
function onDays(picked: readonly number[], time: string, { say, locale }: Wording): string {
  const days = normalizeDays(picked);
  switch (dayPreset(days)) {
    case "everyday":
      return say("routines.when.everyDayAt", { time });
    case "weekdays":
      return say("routines.when.weekdaysAt", { time });
    case "weekends":
      return say("routines.when.weekendsAt", { time });
    case null:
      break;
  }
  if (days.length === 1)
    return say("routines.when.dayAt", { day: weekdayName(days[0] ?? 0, locale), time });
  const names = weekOrder(locale)
    .filter((day) => days.includes(day))
    .map((day) => weekdayName(day, locale, "short"));
  return say("routines.when.daysAt", { days: listOf(names, locale), time });
}

/** A month as the language names it on its own: "February". */
export const monthName = (month: number, locale: string): string =>
  dateFormat(locale, { month: "long", timeZone: "UTC" }).format(Date.UTC(2000, month - 1, 1));

/** A day of the year without its year: "February 29". 2000 is a leap year. */
const yearDay = (month: number, day: number, locale: string) =>
  dateFormat(locale, { month: "long", day: "numeric", timeZone: "UTC" }).format(
    Date.UTC(2000, month - 1, day),
  );

/** "Every day at 08:30", "Mon, Wed and Fri at 9:00 AM", "Every 3 hours", "Once, tomorrow at 09:00". */
export function describeWhen(
  when: When | Schedule,
  words: Wording,
  clock: OtherClock = null,
): string {
  const { say, locale } = words;
  const onClock = (text: string) => {
    if (!clock) return text;
    return clock === "bot"
      ? say("routines.when.onBotClock", { schedule: text })
      : say("routines.when.inZone", { schedule: text, zone: clock.city });
  };
  switch (when.kind) {
    case "time":
      return onClock(onDays(when.days, clockTime(when.hour, when.minute, locale), words));
    case "times": {
      const hours = [...new Set(when.hours)].sort((a, b) => a - b);
      const shown = hours.length > TIMES_SHOWN ? hours.slice(0, TIMES_BEFORE_REST) : hours;
      const times = shown.map((hour) => clockTime(hour, when.minute, locale));
      if (shown.length < hours.length)
        times.push(say("routines.when.moreTimes", { count: hours.length - shown.length }));
      return onClock(onDays(when.days, listOf(times, locale), words));
    }
    case "month": {
      const time = clockTime(when.hour, when.minute, locale);
      return onClock(
        when.day === "last"
          ? say("routines.when.monthEndAt", { time })
          : say("routines.when.monthDayAt", { count: when.day, time }),
      );
    }
    case "year":
      return onClock(
        say("routines.when.yearDayAt", {
          date: yearDay(when.month, when.day, locale),
          time: clockTime(when.hour, when.minute, locale),
        }),
      );
    case "cron":
      return onClock(say("routines.when.custom"));
    case "every":
      return when.minutes % 60 === 0
        ? say("routines.when.everyHours", { count: when.minutes / 60 })
        : say("routines.when.everyMinutes", { count: when.minutes });
    case "once":
      return say("routines.when.onceAt", { when: describeMoment(when.at, words) });
    case "other":
      return say("routines.when.other");
  }
}

/** "today at 08:00", "tomorrow at 9:00 AM", "Monday at 08:00", "12 Oct at 08:00", on the reader's clock. */
export function describeMoment(at: number, words: Wording, withTime = true): string {
  const { say, locale } = words;
  const now = words.now ?? Date.now();
  const days = daysApart(dayKey(now), dayKey(at));
  const sameYear = wallClock(at).y === wallClock(now).y;
  const day =
    days === 0
      ? say("routines.moment.today")
      : days === 1
        ? say("routines.moment.tomorrow")
        : days === -1
          ? say("routines.moment.yesterday")
          : days > 1 && days < 7
            ? dateFormat(locale, { weekday: "long" }).format(at)
            : dateFormat(locale, {
                day: "numeric",
                month: "short",
                ...(sameYear ? {} : { year: "numeric" }),
              }).format(at);
  if (!withTime) return day;
  const time = timeFormat(locale).format(at);
  return say("routines.moment.dayAt", { day, time });
}

/** When it runs next, short: just the day when the schedule already says the time the reader sees. */
export function describeNext(at: number, schedule: Schedule, words: Wording): string {
  const saysTime =
    schedule.kind === "time" || schedule.kind === "month" || schedule.kind === "year";
  return describeMoment(at, words, !saysTime || !showsTime(at, schedule));
}
