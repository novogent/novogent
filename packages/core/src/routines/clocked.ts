import { cronFields, cronOnDay } from "@novogent/api/schemas/cron-line";
import type { Schedule } from "@novogent/api/schemas/routines";

import { weekdayOf } from "../reader-clock.ts";

/** A schedule read on a clock, unlike an interval or an instant. */
export type Clocked = Exclude<Schedule, { kind: "every" | "once" | "other" }>;

export const isClocked = (schedule: Schedule): schedule is Clocked =>
  schedule.kind !== "every" && schedule.kind !== "once" && schedule.kind !== "other";

export interface Firing {
  /** The times of day it fires at, in minutes from midnight on its own clock, earliest first. */
  times: number[];
  /** Whether it fires on a day, `YYYY-MM-DD`. */
  on: (day: string) => boolean;
}

const partsOf = (key: string) => {
  const [year = 1970, month = 1, day = 1] = key.split("-").map(Number);
  return { year, month, day };
};

/** When a schedule fires, as Hermes reads it: a month without the day is skipped. */
export function firingOf(schedule: Clocked): Firing {
  switch (schedule.kind) {
    case "time":
    case "times": {
      const hours = schedule.kind === "time" ? [schedule.hour] : schedule.hours;
      return {
        times: [...new Set(hours)].sort((a, b) => a - b).map((h) => h * 60 + schedule.minute),
        on: (key) => schedule.days.some((day) => day === weekdayOf(key)),
      };
    }
    case "month":
      return {
        times: [schedule.hour * 60 + schedule.minute],
        on: (key) => {
          const { year, month, day } = partsOf(key);
          return schedule.day === "last"
            ? day === new Date(Date.UTC(year, month, 0)).getUTCDate()
            : day === schedule.day;
        },
      };
    case "year":
      return {
        times: [schedule.hour * 60 + schedule.minute],
        on: (key) => {
          const { month, day } = partsOf(key);
          return month === schedule.month && day === schedule.day;
        },
      };
    case "cron": {
      const fields = cronFields(schedule.line);
      if (!fields) return { times: [], on: () => false };
      return {
        times: fields.hours.flatMap((hour) => fields.minutes.map((minute) => hour * 60 + minute)),
        on: (key) => cronOnDay(fields, { ...partsOf(key), weekday: weekdayOf(key) }),
      };
    }
  }
}
