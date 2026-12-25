import assert from "node:assert/strict";
import { test } from "node:test";

import {
  cardStanding,
  decisionStanding,
  putOffsOf,
  repairStanding,
  splitPutOff,
} from "./put-off.ts";

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 2, 9, 0);

test("what was put off leaves the list until its time or until it asks something new", () => {
  const cards = [
    { id: "t-1", kind: "needs_input" as const, since: 5 },
    { id: "t-2", kind: "needs_input" as const, since: 6 },
  ];
  const off = putOffsOf([
    { item: "card:t-1", until: NOW + HOUR, mark: cardStanding(cards[0]!).mark, since: NOW },
  ]);
  const ids = (list: { id: string }[], now = NOW) => {
    const { here, away } = splitPutOff(list as typeof cards, cardStanding, off, now);
    return [here.map((each) => each.id), away.map(({ item }) => item.id)];
  };
  assert.deepEqual(ids(cards), [["t-2"], ["t-1"]]);
  assert.deepEqual(ids(cards, NOW + HOUR), [["t-1", "t-2"], []]);
  assert.deepEqual(ids([{ ...cards[0]!, since: 9 }]), [["t-1"], []]);
});

test("a repair taken off the list is back once it works again", () => {
  const repair = { id: "account:x", cause: "key" as const, since: 5, fixed: false };
  const { key: item, mark } = repairStanding(repair);
  const off = putOffsOf([{ item, until: 8.64e15, mark, since: NOW }]);
  const here = (each: typeof repair) => splitPutOff([each], repairStanding, off, NOW).here.length;
  assert.equal(here(repair), 0);
  assert.equal(here({ ...repair, fixed: true }), 1);
});

test("a decision is back a day before it is due", () => {
  const view = { id: "d1", deadline: NOW + 48 * HOUR };
  const off = putOffsOf([{ item: "decision:d1", until: NOW + 72 * HOUR, mark: "", since: NOW }]);
  const { away } = splitPutOff([view], decisionStanding, off, NOW);
  assert.equal(away[0]?.until, NOW + 24 * HOUR);
  assert.equal(splitPutOff([view], decisionStanding, off, NOW + 24 * HOUR).here.length, 1);
});
