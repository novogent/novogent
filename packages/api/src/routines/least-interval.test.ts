import assert from "node:assert/strict";
import { test } from "node:test";

import { runsTooOften, shortestGap } from "./least-interval";

test("the shortest gap of a cron line counts the change of the hour and of the day", () => {
  const gap = (line: string) => shortestGap({ kind: "cron", line });
  assert.equal(gap("*/5 9-17 * * 1-5"), 5);
  assert.equal(gap("0,50 * * * *"), 10);
  assert.equal(gap("55 0,23 * * *"), 60);
  assert.equal(gap("0,59 0,23 * * *"), 1);
  assert.equal(gap("30 8 * * 1"), 24 * 60);
});

test("a routine that already runs often keeps its interval, but takes no shorter one", () => {
  const every = (minutes: number, gated = false) => ({
    when: { kind: "every", minutes } as const,
    gated,
  });
  assert.equal(runsTooOften(every(5), null), true);
  assert.equal(runsTooOften(every(15), null), false);
  assert.equal(runsTooOften(every(5, true), null), false);
  assert.equal(runsTooOften(every(5), every(5)), false);
  assert.equal(runsTooOften(every(4), every(5)), true);
  assert.equal(runsTooOften(every(5), every(5, true)), true, "its check was taken away");
});
