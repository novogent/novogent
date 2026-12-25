import assert from "node:assert/strict";
import { test } from "node:test";

import { failedRule, toFilters, type HookRule } from "./hook-rules";

const has = (field: string | undefined, ...values: string[]): HookRule => ({
  ...(field ? { field } : {}),
  test: "has",
  values,
});

test("the first condition a call does not meet is named, and none when it meets them all", () => {
  const rules: HookRule[] = [
    has(undefined, "invoice", "fatura"),
    { field: "customer.name", test: "is", values: ["İyi Şarküteri"] },
    { field: "status", test: "not", values: ["draft"] },
  ];
  const call = { kind: "Invoice", customer: { name: "iyi şarküteri" }, status: "paid" };
  assert.equal(failedRule(rules, call), null);
  assert.equal(failedRule(rules, { ...call, kind: "receipt" }), 0);
  assert.equal(failedRule(rules, { ...call, customer: { name: "İyi Şarküteri 2" } }), 1);
  assert.equal(failedRule(rules, { ...call, status: "Draft" }), 2);
  assert.equal(failedRule(rules, { kind: "Invoice" }), 1, "a missing field holds nothing");
});

test("Hermes gets each condition as a filter that reads its escaped text too", () => {
  const [anywhere, event, without] = toFilters([
    has(undefined, "a.b"),
    has("event", "paid"),
    { field: "tags", test: "not", values: ["ş"] },
  ]);
  assert.deepEqual(anywhere, { field: "payload", regex: "(?i)(?:a\\.b)" });
  assert.equal(event?.field, "payload.event", "`event` alone is Hermes's name for the event type");
  assert.deepEqual(without, {
    not: { field: "tags", regex: "(?i)(?:(?:ş|\\\\u015f|Ş|\\\\u015e))" },
  });
});
