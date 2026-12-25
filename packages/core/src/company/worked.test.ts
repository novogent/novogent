import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import type { Worked } from "@novogent/api/schemas/worked";

import { setReaderZone } from "../reader-clock.ts";
import { workedDays, workedMarks, workedOrder, workLanes } from "./worked.ts";

afterEach(() => setReaderZone(null));

const work = (key: string, from: number, to: number): Worked => ({
  key,
  kind: "card",
  state: "open",
  id: key,
  name: key,
  review: null,
  from,
  to,
  runs: 1,
});
const keys = (lanes: ReturnType<typeof workLanes>) =>
  lanes.map((lane) => lane.map((bar) => bar.work.map(({ key }) => key).join("+")));

test("work that overlaps stands side by side, and what follows it takes the line again", () => {
  assert.deepEqual(keys(workLanes([work("a", 0, 10), work("b", 5, 15), work("c", 10, 20)])), [
    ["a", "c"],
    ["b"],
  ]);
  assert.deepEqual(keys(workLanes([work("a", 0, 1), work("b", 2, 3)], { least: 5 })), [
    ["a"],
    ["b"],
  ]);
});

test("a Bot takes five lines at most, and the last one holds the rest", () => {
  const seven = Array.from({ length: 7 }, (_, at) => work(`w${at}`, at, 100));
  const lanes = workLanes(seven);
  assert.equal(lanes.length, 5);
  assert.deepEqual(keys(lanes)[4], ["w4+w5+w6"]);
});

test("a Bot that waits for the person comes first, then whoever worked last", () => {
  const bots = [
    { botId: "ada", work: [work("a", 0, 10)] },
    { botId: "bora", work: [work("b", 0, 30)] },
    { botId: "cem", work: [work("c", 0, 20)] },
  ];
  assert.deepEqual(
    workedOrder(bots, new Set(["ada"])).map(({ botId }) => botId),
    ["ada", "bora", "cem"],
  );
});

test("marks and days are on the reader's clock", () => {
  setReaderZone("Asia/Kolkata");
  const until = Date.UTC(2026, 11, 2, 6, 10);
  const day = workedMarks({ since: until - 86_400_000, until });
  // 12:00, 16:00, 20:00, midnight, 04:00 and 08:00 in a zone half an hour off.
  assert.deepEqual(
    day.map(({ at, day: midnight }) => [new Date(at).toISOString().slice(11, 16), midnight]),
    [
      ["06:30", false],
      ["10:30", false],
      ["14:30", false],
      ["18:30", true],
      ["22:30", false],
      ["02:30", false],
    ],
  );
  assert.equal(workedMarks({ since: until - 7 * 86_400_000, until }).length, 7);
  const late = Date.UTC(2026, 11, 1, 19, 0);
  assert.deepEqual(
    workedDays([{ botId: "ada", work: [work("a", late - 1000, late)] }]).map((each) => each.day),
    ["2026-12-02"],
  );
});
