import assert from "node:assert/strict";
import { test } from "node:test";

import {
  BUILT_IN_TOPICS,
  operatingPolicySchema,
  type OperatingPolicy,
} from "@novogent/api/schemas/company";

import {
  addTopic,
  centsFrom,
  dollarsText,
  normalized,
  policyChanged,
  removeTopic,
  setLevel,
  switchTopic,
} from "./policy.ts";

const saved: OperatingPolicy = {
  levels: { act: null, record: null },
  spendLimitCents: 5_000,
  closedList: BUILT_IN_TOPICS.map((id) => ({ id, text: null, on: true })),
  approvalMode: "off",
  fileSnapshots: true,
  holdSends: false,
  checkSends: false,
  planReserve: 0,
  plansOnly: false,
  advice: "matters",
  reviewBot: null,
};

test("the limit reads and writes as dollars", () => {
  assert.equal(dollarsText(5_000), "50");
  assert.equal(dollarsText(1_250), "12.50");
  assert.equal(centsFrom("50"), 5_000);
  assert.equal(centsFrom(" $1,200.5 "), 120_050);
  // Turkish writes the decimal comma and a dot between thousands.
  assert.equal(centsFrom("12,50"), 1_250);
  assert.equal(centsFrom("۱٬۲۰۰٫۵۰"), 120_050);
  assert.equal(centsFrom("12,5"), 1_250);
  assert.equal(centsFrom("1.200,50"), 120_050);
  assert.equal(centsFrom("1,200"), 120_000);
  assert.equal(centsFrom("0"), 0);
  for (const wrong of ["", "-5", "12.345", "fifty", "1e3", "10000000"])
    assert.equal(centsFrom(wrong), null, wrong);
});

test("an own topic is added switched on with an id the API takes; blank words add nothing", () => {
  const added = addTopic(saved, "  Anything said to the press ");
  const own = added.closedList.at(-1);
  assert.equal(own?.text, "Anything said to the press");
  assert.equal(own?.on, true);
  assert.ok(operatingPolicySchema.safeParse(added).success);
  assert.equal(addTopic(saved, "   "), saved);
  const twice = addTopic(added, "Hiring");
  assert.equal(new Set(twice.closedList.map((item) => item.id)).size, twice.closedList.length);
});

test("a built-in topic is switched, never removed; an own topic is removed", () => {
  const off = switchTopic(saved, "legal", false);
  assert.equal(off.closedList.find((item) => item.id === "legal")?.on, false);
  assert.equal(removeTopic(off, "legal"), off);
  const added = addTopic(saved, "Hiring");
  const id = added.closedList.at(-1)?.id ?? "";
  assert.deepEqual(removeTopic(added, id).closedList, saved.closedList);
});

test("Save has something to do only when the draft differs beyond spaces", () => {
  assert.equal(policyChanged(saved, saved), false);
  assert.equal(policyChanged(saved, setLevel(saved, "act", "   ")), false);
  const worded = setLevel(saved, "record", " Anything a customer sees ");
  assert.equal(policyChanged(saved, worded), true);
  assert.equal(normalized(worded).levels.record, "Anything a customer sees");
  assert.equal(policyChanged(saved, { ...saved, approvalMode: "smart" }), true);
});
