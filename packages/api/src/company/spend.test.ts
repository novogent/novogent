import assert from "node:assert/strict";
import { test } from "node:test";

import { baselineFor, monthOf, monthSpend, storedReading, type UsageReading } from "./spend";

const reading = (
  at: string,
  byDay: Record<string, number>,
  byModel: Record<string, number> = {},
  unpriced: Record<string, Record<string, number>> = {},
  auxiliary = 0,
): UsageReading => ({ at: new Date(at).getTime(), byDay, byModel, unpriced, auxiliary });

test("a month counts its own sessions whole and what an older Bot Chat added since it began", () => {
  const baseline = reading("2026-11-30T23:59:00", { "2026-11-02": 4, "2026-11-30": 1 });
  const now = reading("2026-12-10T12:00:00", {
    "2026-11-02": 6.5,
    "2026-11-30": 1,
    "2026-12-03": 0.25,
    "2026-12-09": 1,
  });
  assert.equal(monthSpend("2026-12", now, baseline).total, 2.5 + 0.25 + 1);
});

test("an older day the baseline lacks counts nothing, and a shrinking day never counts below zero", () => {
  const baseline = reading("2026-11-20T10:00:00", { "2026-11-02": 4 });
  const now = reading("2026-12-02T10:00:00", { "2026-11-02": 3, "2026-11-25": 9, "2026-12-01": 2 });
  assert.equal(monthSpend("2026-12", now, baseline).total, 2);
});

test("auxiliary calls, which no day includes, add what they grew by since the baseline", () => {
  const baseline = reading("2026-11-30T23:59:00", { "2026-11-02": 4 }, {}, {}, 0.3);
  const now = reading("2026-12-05T00:00:00", { "2026-11-02": 4, "2026-12-04": 1 }, {}, {}, 0.55);
  assert.equal(monthSpend("2026-12", now, baseline).total, 1.25);
  // Hermes's year-long window can drop old auxiliary calls; a smaller sum never counts below zero.
  assert.equal(monthSpend("2026-12", baseline, now).total, 0);
});

test("per model, the growth since the baseline, and a model that did not grow is left out", () => {
  const baseline = reading("2026-11-30T23:59:00", {}, { "model-a": 3, "model-b": 1 });
  const now = reading("2026-12-05T00:00:00", {}, { "model-a": 4.5, "model-b": 1, "model-c": 0.5 });
  assert.deepEqual(monthSpend("2026-12", now, baseline).byModel, {
    "model-a": 1.5,
    "model-c": 0.5,
  });
});

test("a model that ran this month at no price Hermes counts is named with its service, and one idle since the baseline is not", () => {
  const baseline = reading(
    "2026-11-30T23:59:00",
    {},
    {},
    { "openai-codex": { "gpt-5.6-terra": 19 }, local: { "local-7b": 4 } },
  );
  const now = reading(
    "2026-12-02T09:00:00",
    {},
    {},
    { "openai-codex": { "gpt-5.6-terra": 31, "codex-mini": 2 }, local: { "local-7b": 4 } },
  );
  assert.deepEqual(monthSpend("2026-12", now, baseline).unpriced, [
    { model: "codex-mini", service: "openai-codex" },
    { model: "gpt-5.6-terra", service: "openai-codex" },
  ]);
  assert.deepEqual(monthSpend("2026-12", now, now).unpriced, []);
});

test("a stored reading without the calls Hermes billed at nothing or the auxiliary cost is not a reading", () => {
  const kept = reading("2026-12-01T10:00:00", { "2026-12-01": 1 }, { a: 1 }, { s: { b: 2 } });
  assert.deepEqual(storedReading(JSON.parse(JSON.stringify(kept))), kept);
  const { unpriced: _left, ...older } = kept;
  assert.equal(storedReading(older), null);
  const { auxiliary: _also, ...withoutAuxiliary } = kept;
  assert.equal(storedReading(withoutAuxiliary), null);
  assert.equal(storedReading({ ...kept, byDay: { "2026-12-01": -1 } }), null);
});

test("the baseline is kept within a month, the last reading of the month before after it, and the first reading with nothing stored", () => {
  const first = reading("2026-11-10T08:00:00", { "2026-11-10": 1 });
  const lastOfNovember = reading("2026-11-30T23:58:00", { "2026-11-10": 2 });
  const december = reading("2026-12-01T00:01:00", { "2026-11-10": 2.5 });
  assert.equal(baselineFor("2026-11", null, first), first);
  const stored = { month: "2026-11", baseline: first, latest: lastOfNovember };
  assert.equal(baselineFor("2026-11", stored, lastOfNovember), first);
  assert.equal(baselineFor("2026-12", stored, december), lastOfNovember);
  assert.equal(monthSpend("2026-12", december, lastOfNovember).total, 0.5);
});

test("the month is the local calendar month Hermes names its days by", () => {
  assert.equal(monthOf(new Date(2026, 11, 1, 0, 0, 1).getTime()), "2026-12");
  assert.equal(monthOf(new Date(2026, 10, 30, 23, 59).getTime()), "2026-11");
});
