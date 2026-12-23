import assert from "node:assert/strict";
import { test } from "node:test";

import type { Routine } from "@novogent/api/schemas/routines";

import { dayKey } from "../reader-clock.ts";
import { calendarOf, nextRun, routineRuns, spanDays, stepSpan } from "./calendar.ts";
import { routineKey } from "./groups.ts";

const now = Date.UTC(2026, 11, 2, 9, 0); // Wednesday 2 Dec 2026, 09:00 UTC (12:00 in Istanbul)
const weekStart = Date.UTC(2026, 10, 30); // Monday 30 Nov 2026
const weekEnd = Date.UTC(2026, 11, 7);

const routine = (
  fields: Partial<Routine> = {},
): Pick<Routine, "id" | "botId" | "schedule" | "timezone" | "status" | "nextRunAt"> => ({
  id: "r1",
  botId: "ada",
  schedule: { kind: "time", hour: 8, minute: 30, days: [1, 2, 3, 4, 5] },
  timezone: "Europe/Istanbul",
  status: "on",
  nextRunAt: Date.UTC(2026, 11, 3, 5, 30),
  ...fields,
});

test("a weekday routine shows at its own clock's time on the days ahead, never on a weekend or before now", () => {
  const { runs } = routineRuns(routine(), weekStart, weekEnd, now);
  // 08:30 in Istanbul is 05:30 UTC; Wednesday's has passed by 09:00 UTC.
  assert.deepEqual(runs, [Date.UTC(2026, 11, 3, 5, 30), Date.UTC(2026, 11, 4, 5, 30)]);

  // Without its own zone it keeps the Bot's, read from its next run: here 3 hours ahead of UTC too.
  const botZone = routineRuns(routine({ timezone: null }), weekStart, weekEnd, now);
  assert.deepEqual(botZone.runs, runs);

  assert.deepEqual(routineRuns(routine({ status: "paused" }), weekStart, weekEnd, now).runs, []);
});

test("an hourly routine lists each run; one more often than hourly is one line", () => {
  const every3h = routine({
    schedule: { kind: "every", minutes: 180 },
    nextRunAt: Date.UTC(2026, 11, 2, 10, 0),
  });
  const day = routineRuns(every3h, Date.UTC(2026, 11, 2), Date.UTC(2026, 11, 3), now);
  assert.deepEqual(
    day.runs.map((at) => new Date(at).getUTCHours()),
    [10, 13, 16, 19, 22],
  );

  const every15 = routine({
    id: "r2",
    schedule: { kind: "every", minutes: 15 },
    nextRunAt: Date.UTC(2026, 11, 2, 9, 15),
  });
  const { runs, repeats } = calendarOf([every15, every3h], weekStart, weekEnd, now);
  const shared = calendarOf([every3h, { ...every3h, botId: "bora" }], weekStart, weekEnd, now);
  assert.equal(shared.runs.length, runs.length * 2);
  assert.equal(new Set(shared.runs.map((run) => routineKey(run.botId, run.routineId))).size, 2);
  assert.equal(
    runs.every((run) => run.routineId === "r1"),
    true,
  );
  assert.deepEqual(
    repeats.map((repeat) => repeat.minutes),
    [15],
  );
});

test("monthly, yearly and cron routines run on their own days, and a short month is skipped", () => {
  const runs = (schedule: Routine["schedule"], months: number) =>
    routineRuns(
      routine({ schedule, timezone: "UTC", nextRunAt: null }),
      now,
      Date.UTC(2026, 11 + months, 1),
      now,
    ).runs.map((at) => new Date(at).toISOString().slice(0, 16));
  assert.deepEqual(runs({ kind: "month", day: 31, hour: 9, minute: 0 }, 5), [
    "2026-12-31T09:00",
    "2027-01-31T09:00",
    "2027-03-31T09:00",
  ]);
  assert.deepEqual(runs({ kind: "month", day: "last", hour: 9, minute: 0 }, 3).slice(1), [
    "2027-01-31T09:00",
    "2027-02-28T09:00",
  ]);
  assert.deepEqual(runs({ kind: "times", hours: [9, 17], minute: 0, days: [4] }, 1).slice(0, 2), [
    "2026-12-03T09:00",
    "2026-12-03T17:00",
  ]);
  // The first of the month or any Monday, as Hermes reads a line with both.
  assert.deepEqual(runs({ kind: "cron", line: "0 9 1 * 1" }, 2).slice(3, 6), [
    "2026-12-28T09:00",
    "2027-01-01T09:00",
    "2027-01-04T09:00",
  ]);
  const leap = { kind: "year", month: 2, day: 29, hour: 9, minute: 0 } as const;
  assert.equal(
    nextRun(routine({ schedule: leap, timezone: "UTC", status: "paused", nextRunAt: null }), now),
    Date.UTC(2028, 1, 29, 9, 0),
  );
});

test("a paused routine runs next when its schedule would fire if resumed now; one that is on keeps Hermes's", () => {
  const paused = (fields: Partial<Routine>) =>
    nextRun(routine({ status: "paused", nextRunAt: null, ...fields }), now);
  // Wednesday's 08:30 in Istanbul has passed, so Thursday's.
  assert.equal(paused({}), Date.UTC(2026, 11, 3, 5, 30));
  assert.equal(paused({ schedule: { kind: "every", minutes: 180 } }), now + 180 * 60_000);
  assert.equal(paused({ schedule: { kind: "other", text: "@reboot" } }), null);

  assert.equal(nextRun(routine({ nextRunAt: null }), now), null);
  assert.equal(nextRun(routine(), now), Date.UTC(2026, 11, 3, 5, 30));
});

test("a month shows as whole weeks from the language's first weekday, and steps month by month", () => {
  const tr = spanDays("2026-12-15", "month", "tr", "UTC");
  assert.equal(tr[0]?.key, "2026-11-30");
  assert.equal(tr.length % 7, 0);
  assert.equal(tr.at(-1)?.key, "2027-01-03");
  assert.equal(tr.filter((day) => day.inMonth).length, 31);

  const en = spanDays("2026-12-15", "week", "en-US", "UTC");
  assert.equal(en[0]?.key, "2026-12-13");

  assert.equal(stepSpan("2026-12-31", "month", 1), "2027-01-01");
  assert.equal(dayKey(Date.UTC(2026, 11, 2, 22, 0), "Europe/Istanbul"), "2026-12-03");
});
