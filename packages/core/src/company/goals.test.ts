import assert from "node:assert/strict";
import { test } from "node:test";

import type { OrgMember } from "@novogent/api/schemas/organization";

import {
  botGoals,
  goalTrend,
  keepsLine,
  managerChoices,
  memberOf,
  numberFrom,
  numberText,
  orgOrder,
} from "./goals.ts";

const ADA = "b~aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const BORA = "b~bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const CEM = "b~cccccccccccccccccccccccccccccccc";
const DORA = "b~dddddddddddddddddddddddddddddddd";

const member = (key: string, name: string, reportsTo: string | null = null): OrgMember => ({
  key,
  kind: key.startsWith("bot:") ? "bot" : "person",
  ref: key.slice(key.indexOf(":") + 1),
  name,
  title: null,
  reportsTo,
  keeps: null,
  superadmin: false,
  picture: null,
});

const value = (amount: number) => ({
  value: amount,
  unit: "USD",
  sourceFile: "finance/revenue.md",
  note: null,
  by: { kind: "bot" as const, id: ADA },
  at: 0,
});

test("a goal's trend compares this week with last week, and needs both", () => {
  assert.equal(goalTrend({ thisWeek: value(5), lastWeek: value(3) }), "up");
  assert.equal(goalTrend({ thisWeek: value(2), lastWeek: value(3) }), "down");
  assert.equal(goalTrend({ thisWeek: value(3), lastWeek: value(3) }), "same");
  assert.equal(goalTrend({ thisWeek: value(3), lastWeek: null }), null);
  assert.equal(goalTrend({ thisWeek: null, lastWeek: value(3) }), null);
});

test("the chart lists each member under the one it reports to, people first at each level", () => {
  const members = [
    member(`bot:${BORA}`, "bora", `bot:${ADA}`),
    member(`bot:${ADA}`, "ada", "person:u2"),
    member("person:u2", "Ece", "person:u1"),
    member("person:u1", "Deniz"),
    member(`bot:${CEM}`, "cem"),
    member("person:u3", "Ali", "person:u1"),
    member(`bot:${DORA}`, "dora", "person:gone"),
  ];
  assert.deepEqual(
    orgOrder(members).map((node) => [node.member.key, node.depth, node.reports]),
    [
      ["person:u1", 0, 2],
      ["person:u3", 1, 0],
      ["person:u2", 1, 1],
      [`bot:${ADA}`, 2, 1],
      [`bot:${BORA}`, 3, 0],
      [`bot:${CEM}`, 0, 0],
      [`bot:${DORA}`, 0, 0],
    ],
  );
});

test("a loop the server would refuse still lists every member once", () => {
  const a = `bot:${ADA}`;
  const b = `bot:${BORA}`;
  const order = orgOrder([member(a, "a", b), member(b, "b", a)]);
  assert.deepEqual(order.map((node) => node.member.key).sort(), [a, b]);
});

test("a member may report to anyone but itself and those under it", () => {
  const members = [
    member("person:u1", "Deniz"),
    member("person:u2", "Ece", "person:u1"),
    member(`bot:${ADA}`, "ada", "person:u2"),
    member(`bot:${BORA}`, "bora"),
  ];
  assert.deepEqual(
    managerChoices(members, "person:u2").map((each) => each.key),
    ["person:u1", `bot:${BORA}`],
  );
  assert.deepEqual(
    managerChoices(members, "person:u1").map((each) => each.key),
    [`bot:${BORA}`],
  );
});

test("a Bot's directory entry reads on one line, without list marks or empty lines", () => {
  assert.equal(
    keepsLine("- The price list\n\n* Supplier contacts \nThe bank login"),
    "The price list; Supplier contacts; The bank login",
  );
});

test("a member key names a person or a Bot", () => {
  assert.deepEqual(memberOf("person:u1"), { kind: "person", ref: "u1" });
  assert.deepEqual(memberOf(`bot:${ADA}`), { kind: "bot", ref: ADA });
  assert.equal(memberOf("bot:ada"), null);
  assert.equal(memberOf("person:bot:ada"), null);
  assert.equal(memberOf("company"), null);
});

test("a typed number reads as the person's language writes it", () => {
  assert.equal(numberFrom("10.000", "tr"), 10_000);
  assert.equal(numberFrom("12,5", "tr"), 12.5);
  assert.equal(numberFrom("1.200,75", "tr"), 1_200.75);
  assert.equal(numberFrom("1.5", "tr"), null, "a group of one digit is not a Turkish number");
  assert.equal(numberFrom("10,000", "en"), 10_000);
  assert.equal(numberFrom("12.5", "en"), 12.5);
  assert.equal(numberFrom("10.000", "en"), 10);
  assert.equal(numberFrom(" -3 ", "en"), -3);
  assert.equal(numberFrom("", "en"), null);
  assert.equal(numberFrom("ten", "en"), null);
  assert.equal(numberFrom("1e5", "en"), null);
  assert.equal(numberFrom("1.234,5", "de"), 1_234.5);
  assert.equal(numberFrom("١٬٢٣٤٫٥", "ar-EG"), 1_234.5, "a number typed with Arabic digits");
  for (const language of ["fr", "pt-BR", "ru", "hi", "fa"])
    assert.equal(numberFrom(numberText(1_234_567.5, language), language), 1_234_567.5, language);
  assert.equal(numberText(12.5, "tr"), "12,5");
  assert.equal(numberText(12.5, "en"), "12.5");
  assert.equal(numberFrom(numberText(1_200.75, "tr"), "tr"), 1_200.75);
});

test("a Bot's goals are those with work it was handed or handed over", () => {
  const work = (assignee: string, assignedBy: string) => ({
    cardId: `${assignee}-${assignedBy}`,
    title: "Work",
    assignee,
    assignedBy,
    status: "done",
    at: 0,
  });
  const goals = [
    { id: "g1", projects: [{ id: "p1", title: "Store", work: [work(ADA, CEM)] }], work: [] },
    { id: "g2", projects: [], work: [work(BORA, CEM)] },
    { id: "g3", projects: [{ id: "p3", title: "Ads", work: [] }], work: [] },
  ];
  assert.deepEqual(
    botGoals(goals, ADA).map((goal) => goal.id),
    ["g1"],
    "handed work under a project, even done",
  );
  assert.deepEqual(
    botGoals(goals, CEM).map((goal) => goal.id),
    ["g1", "g2"],
    "the Bot that handed it over",
  );
  assert.deepEqual(botGoals(goals, DORA), [], "none for a Bot with no work linked");
});
