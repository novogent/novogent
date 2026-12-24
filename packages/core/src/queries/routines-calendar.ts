import type { Routine } from "@novogent/api/schemas/routines";
import { useTranslation } from "@novogent/i18n";

import {
  addDays,
  calendarOf,
  type CalendarDay,
  type CalendarRepeat,
  type CalendarRun,
  type CalendarSpan,
  dateFormat,
  dayKey,
  dayStart,
  routineKey,
  spanDays,
} from "../index.ts";
import { useRoutineWords } from "./routines.ts";

/** A `YYYY-MM-DD` key as a date to format; read in UTC so no zone moves it to the next day. */
export const keyDate = (key: string): number => {
  const [y = 1970, mo = 1, d = 1] = key.split("-").map(Number);
  return Date.UTC(y, mo - 1, d);
};

/**
 * Every routine on a calendar of a day, a week or a month around `day`: the days shown, each one's
 * runs still ahead and the routines that repeat through it, and what the span is called.
 */
export function useCalendarView(routines: readonly Routine[], span: CalendarSpan, day: string) {
  const { i18n } = useTranslation();
  const { now, name, schedule } = useRoutineWords();
  const locale = i18n.language;
  const today = dayKey(now);
  const days = spanDays(day, span, locale);
  const last = days.at(-1)?.key ?? day;
  const from = days[0]?.start ?? dayStart(day);
  const to = dayStart(addDays(last, 1));
  const { runs, repeats } = calendarOf(routines, from, to, now);
  const known = new Map(
    routines.map((routine) => [routineKey(routine.botId, routine.id), routine]),
  );
  const byDay = new Map<string, CalendarRun[]>();
  for (const run of runs) {
    const key = dayKey(run.at);
    byDay.set(key, [...(byDay.get(key) ?? []), run]);
  }
  const format = (options: Intl.DateTimeFormatOptions) =>
    dateFormat(locale, { ...options, timeZone: "UTC" });
  return {
    today,
    days,
    selected: days.find((each) => each.key === day) ?? days[0],
    showsToday: days.some((each) => each.key === today && each.inMonth),
    /** The days a list shows: those already over are left out. */
    listed: days.filter((each) => each.key >= today),
    /** The whole span is over. */
    over: last < today,
    isOver: (target: CalendarDay): boolean => target.key < today,
    empty: runs.length === 0 && repeats.length === 0,
    title:
      span === "day"
        ? format({ weekday: "long", day: "numeric", month: "long" }).format(keyDate(day))
        : span === "week"
          ? format({ day: "numeric", month: "short", year: "numeric" }).formatRange(
              keyDate(days[0]?.key ?? day),
              keyDate(last),
            )
          : format({ month: "long", year: "numeric" }).format(keyDate(day)),
    runsOn: (target: CalendarDay): CalendarRun[] => byDay.get(target.key) ?? [],
    repeatsOn: (target: CalendarDay): CalendarRepeat[] => {
      const end = dayStart(addDays(target.key, 1));
      return target.key < today ? [] : repeats.filter((repeat) => repeat.from < end);
    },
    routineOf: (entry: { botId: string; routineId: string }): Routine | undefined =>
      known.get(routineKey(entry.botId, entry.routineId)),
    name,
    schedule,
  };
}
