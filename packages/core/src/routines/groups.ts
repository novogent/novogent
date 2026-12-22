import type { Routine } from "@novogent/api/schemas/routines";

import { addDays, dayKey } from "../reader-clock.ts";
import { nextRun, spanDays } from "./calendar.ts";

/** A routine ID belongs to one Bot. Lists across computers need both IDs. */
export function routineKey(botId: string, routineId: string) {
  return `${botId}:${routineId}`;
}

export type RoutineGroupKey = "today" | "week" | "next" | "later" | "done";

/** A group of the routines list, with the days it covers on the reader's clock. */
export interface RoutineGroup {
  key: RoutineGroupKey;
  routines: Routine[];
  /** The first and last day (`YYYY-MM-DD`) the group covers; none for one without dates. */
  from?: string;
  to?: string;
}

const ORDER: readonly RoutineGroupKey[] = ["today", "week", "next", "later", "done"];

/**
 * The routines by when they next run: today, the rest of this week, next week and later, each in
 * the order they run. A routine that runs now counts as today's, and a paused one keeps its place
 * by when its schedule would fire. The one-offs that already ran, or whose time passed while
 * paused, close the list.
 */
export function groupRoutines(
  routines: readonly Routine[],
  now: number,
  locale: string,
): RoutineGroup[] {
  const today = dayKey(now);
  const weekEnd = spanDays(today, "week", locale).at(-1)?.key ?? today;
  const nextEnd = addDays(weekEnd, 7);
  const buckets = new Map<RoutineGroupKey, { routine: Routine; at: number }[]>(
    ORDER.map((key) => [key, []]),
  );
  const keyOf = (routine: Routine, at: number | null): RoutineGroupKey => {
    if (routine.status === "done") return "done";
    if (routine.running) return "today";
    if (at === null) return "later";
    if (routine.status === "paused" && routine.schedule.kind === "once" && at <= now) return "done";
    const day = dayKey(at);
    if (day <= today) return "today";
    if (day <= weekEnd) return "week";
    if (day <= nextEnd) return "next";
    return "later";
  };
  for (const routine of routines) {
    const at = routine.running ? -1 : nextRun(routine, now);
    const key = keyOf(routine, at);
    // The done close the list by name; every other group runs in time order.
    buckets.get(key)?.push({ routine, at: key === "done" ? 0 : (at ?? Number.POSITIVE_INFINITY) });
  }
  const range: Record<RoutineGroupKey, { from?: string; to?: string }> = {
    today: { from: today, to: today },
    week: { from: addDays(today, 1), to: weekEnd },
    next: { from: addDays(weekEnd, 1), to: nextEnd },
    later: {},
    done: {},
  };
  return ORDER.flatMap((key) => {
    const list = buckets.get(key) ?? [];
    if (list.length === 0) return [];
    list.sort((a, b) => a.at - b.at || a.routine.name.localeCompare(b.routine.name, locale));
    return [{ key, routines: list.map((each) => each.routine), ...range[key] }];
  });
}

// A `YYYY-MM-DD` key as a date to format; read in UTC so no zone moves it to another day.
const keyDate = (key: string) => {
  const [y = 1970, mo = 1, d = 1] = key.split("-").map(Number);
  return Date.UTC(y, mo - 1, d);
};

/** The days a group covers, as its heading's note: "Thursday, 17 December", "18–20 December". */
export function groupDays(group: RoutineGroup, locale: string): string | null {
  if (!group.from || !group.to) return null;
  if (group.key === "today") {
    return new Intl.DateTimeFormat(locale, {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(keyDate(group.from));
  }
  const format = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  return group.from === group.to
    ? format.format(keyDate(group.from))
    : format.formatRange(keyDate(group.from), keyDate(group.to));
}
