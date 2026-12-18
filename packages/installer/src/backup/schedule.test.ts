import assert from "node:assert/strict";
import { test } from "node:test";

import { dueAt, isSchedule, scheduleRuns } from "./schedule.ts";

test("a backup is due once the schedule fired since the last one, else at its next run", () => {
  const at = (text: string) => new Date(`2026-12-11T${text}`);
  const now = at("10:30:00");
  assert.deepEqual(dueAt("0 4 * * *", at("04:00:20"), now), new Date("2026-12-12T04:00:00"));
  // The server was off at 04:00, or the schedule changed to one that fired since.
  assert.deepEqual(dueAt("0 4 * * *", new Date("2026-12-10T04:00:20"), now), now);
  assert.deepEqual(dueAt("0 */6 * * *", at("04:00:20"), now), now);
  assert.deepEqual(dueAt("0 4 * * *", null, now), now);
  assert.deepEqual(
    scheduleRuns("*/15 * * * *", 2, now).map((run) => run.getMinutes()),
    [45, 0],
  );
});

test("a pattern with seconds, a bad field or no run left is not a schedule", () => {
  assert.equal(isSchedule("0 4 * * MON-FRI"), true);
  assert.equal(isSchedule("@daily"), true);
  for (const pattern of ["* * * * * *", "61 * * * *", "0 0 30 2 *", "every night", ""])
    assert.equal(isSchedule(pattern), false, pattern);
  assert.equal(dueAt("0 0 30 2 *", new Date("2026-12-10T04:00:00")), null);
});
