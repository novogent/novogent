import assert from "node:assert/strict";
import { test } from "node:test";

import type { Routine } from "@novogent/api/schemas/routines";

import { groupRoutines } from "./groups.ts";

// Wednesday 16 Dec 2026, 10:00 UTC. The instants below stay on their UTC day on any reader's clock
// from UTC-10 to UTC+11, so the groups hold there.
const now = Date.UTC(2026, 11, 16, 10, 0);

const routine = (fields: Partial<Routine>): Routine => ({
  id: "r1",
  botId: "ada",
  name: "Morning briefing",
  instruction: "Brief me.",
  schedule: { kind: "time", hour: 11, minute: 0, days: [1, 2, 3, 4, 5] },
  scheduleText: "0 11 * * 1-5",
  timezone: "UTC",
  status: "on",
  running: false,
  nextRunAt: null,
  lastRun: null,
  failing: null,
  delivery: { chat: true, channels: [] },
  result: "card",
  reportsTo: null,
  report: null,
  check: null,
  watch: null,
  onlyAfterChanges: false,
  ifMissed: "run",
  remembers: true,
  startsFrom: null,
  createdAt: 1,
  review: null,
  model: null,
  thinking: "auto",
  ...fields,
});

const names = (groups: ReturnType<typeof groupRoutines>) =>
  Object.fromEntries(groups.map((group) => [group.key, group.routines.map((each) => each.name)]));

test("a paused routine keeps its place by when its schedule would fire, never a group of its own", () => {
  const groups = groupRoutines(
    [
      routine({ name: "Invoices", nextRunAt: Date.UTC(2026, 11, 17, 12, 0) }),
      routine({ name: "Stand-up", status: "paused" }),
      routine({
        name: "Launch post",
        status: "paused",
        schedule: { kind: "once", at: Date.UTC(2026, 11, 18, 12, 0) },
      }),
      routine({
        name: "Old reminder",
        status: "paused",
        schedule: { kind: "once", at: Date.UTC(2026, 11, 15, 9, 0) },
      }),
      routine({
        name: "Announcement",
        status: "done",
        schedule: { kind: "once", at: Date.UTC(2026, 11, 14, 9, 0) },
      }),
    ],
    now,
    "tr",
  );
  assert.deepEqual(names(groups), {
    today: ["Stand-up"],
    week: ["Invoices", "Launch post"],
    done: ["Announcement", "Old reminder"],
  });
  assert.deepEqual(
    groups.map((group) => group.key),
    ["today", "week", "done"],
  );
});

test("a paused schedule in Hermes's own words has no time to place it by, so it waits under later", () => {
  const groups = groupRoutines(
    [routine({ status: "paused", schedule: { kind: "other", text: "@reboot" } })],
    now,
    "tr",
  );
  assert.deepEqual(names(groups), { later: ["Morning briefing"] });
});
