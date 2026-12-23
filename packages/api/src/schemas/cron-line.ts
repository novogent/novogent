// A five-field cron line as the numbers it fires on. Kept free of zod so a form can check a line as
// it is typed; Hermes reads the line again when it is saved and has the last word.

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** The most days a month can have; February's in a leap year. */
export const monthLength = (month: number): number =>
  month === 2 ? 29 : [4, 6, 9, 11].includes(month) ? 30 : 31;

/** Whether a month can have this day in some year: 29 February can, 30 February cannot. */
export const isMonthDay = (month: number, day: number): boolean => day <= monthLength(month);

export interface CronFields {
  minutes: number[];
  hours: number[];
  /** Days of the month; null for any, `last` for the month's last day. */
  monthDays: number[] | "last" | null;
  months: number[] | null;
  /** 0 is Sunday; null for any. */
  weekdays: number[] | null;
}

/** The numbers one field names, in order; null when it is not a valid field. */
function fieldValues(text: string, min: number, max: number, names: readonly string[] = []) {
  const valueOf = (word: string): number | null => {
    const named = names.indexOf(word.toLowerCase());
    const value = named >= 0 ? named + min : /^\d{1,2}$/.test(word) ? Number(word) : Number.NaN;
    return value >= min && value <= max ? value : null;
  };
  const found = new Set<number>();
  for (const part of text.split(",")) {
    const match = /^(\*|[a-z\d]+)(?:-([a-z\d]+))?(?:\/(\d{1,2}))?$/i.exec(part);
    if (!match) return null;
    const [, first = "", last, every] = match;
    if (first === "*" && last !== undefined) return null;
    const step = every === undefined ? 1 : Number(every);
    if (step < 1 || step > max) return null;
    const from = first === "*" ? min : valueOf(first);
    const to =
      last !== undefined ? valueOf(last) : first === "*" || every !== undefined ? max : from;
    if (from === null || to === null) return null;
    // `fri-mon` goes round the week; a step over such a range is read differently by each parser.
    if (from > to && every !== undefined) return null;
    if (from <= to) for (let value = from; value <= to; value += step) found.add(value);
    else {
      for (let value = from; value <= max; value += 1) found.add(value);
      for (let value = min; value <= to; value += 1) found.add(value);
    }
  }
  return [...found].sort((a, b) => a - b);
}

/** What a line of five fields fires on; null when it is not one, or names a day that never comes. */
export function cronFields(line: string): CronFields | null {
  const [minute, hour, dom, month, dow, ...rest] = line.trim().split(/\s+/);
  if (!minute || !hour || !dom || !month || !dow || rest.length > 0) return null;
  const minutes = fieldValues(minute, 0, 59);
  const hours = fieldValues(hour, 0, 23);
  const everyDay = fieldValues(dom, 1, 31);
  const last = /^l$/i.test(dom);
  const months = fieldValues(month, 1, 12, MONTHS);
  // Both 0 and 7 are Sunday.
  const weekdays = fieldValues(dow, 0, 7, WEEKDAYS)?.map((day) => day % 7);
  if (!minutes || !hours || !months || !weekdays || (!everyDay && !last)) return null;
  const week = [...new Set(weekdays)].sort((a, b) => a - b);
  const monthDays = last ? ("last" as const) : everyDay?.length === 31 ? null : everyDay;
  const anyWeekday = week.length === 7;
  if (
    anyWeekday &&
    Array.isArray(monthDays) &&
    !months.some((each) => monthDays.some((day) => isMonthDay(each, day)))
  )
    return null;
  return {
    minutes,
    hours,
    monthDays,
    months: months.length === 12 ? null : months,
    weekdays: anyWeekday ? null : week,
  };
}

/** Whether the line fires on this day. With days of the month and of the week, either is enough. */
export function cronOnDay(
  fields: CronFields,
  day: { year: number; month: number; day: number; weekday: number },
): boolean {
  const { monthDays, months, weekdays } = fields;
  if (months && !months.includes(day.month)) return false;
  const inWeek = weekdays?.includes(day.weekday) ?? null;
  const inMonth =
    monthDays === null
      ? null
      : monthDays === "last"
        ? day.day === new Date(Date.UTC(day.year, day.month, 0)).getUTCDate()
        : monthDays.includes(day.day);
  if (inWeek === null) return inMonth ?? true;
  return inMonth === null ? inWeek : inWeek || inMonth;
}
