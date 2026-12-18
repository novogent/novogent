import assert from "node:assert/strict";
import { test } from "node:test";

import { dayKind, needsTimeHeader, timeHeader } from "./times.ts";

const at = (y: number, m: number, d: number, h = 12, min = 0) =>
  new Date(y, m - 1, d, h, min).getTime();

test("a header after an hour's pause or on a new day", () => {
  assert.equal(needsTimeHeader(null, at(2026, 11, 2)), true);
  assert.equal(needsTimeHeader(at(2026, 11, 2, 10), at(2026, 11, 2, 10, 59)), false);
  assert.equal(needsTimeHeader(at(2026, 11, 2, 10), at(2026, 11, 2, 11)), true);
  assert.equal(needsTimeHeader(at(2026, 11, 2, 23, 50), at(2026, 11, 3, 0, 5)), true);
});

test("days read as today, yesterday, a weekday, then a date", () => {
  const now = at(2026, 11, 28, 15);
  assert.equal(dayKind(at(2026, 11, 28, 9), now), "today");
  assert.equal(dayKind(at(2026, 11, 27, 9), now), "yesterday");
  assert.equal(dayKind(at(2026, 11, 24, 9), now), "weekday");
  assert.equal(dayKind(at(2026, 10, 12, 9), now), "date");
  assert.equal(dayKind(at(2025, 10, 12, 9), now), "dateYear");
  const header = timeHeader(at(2026, 11, 28, 14, 5), now, "en-GB", {
    today: "Today",
    yesterday: "Yesterday",
  });
  assert.deepEqual(header, { day: "Today", time: "14:05" });
});
