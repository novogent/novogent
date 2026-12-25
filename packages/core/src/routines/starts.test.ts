import assert from "node:assert/strict";
import { test } from "node:test";

import type { Routine } from "@novogent/api/schemas/routines";

import { createInput, draftProblem, editDraft, ownDraft, updateInput, withStart } from "./draft.ts";
import { describeStart, startDraft, startFields } from "./starts.ts";

const now = Date.UTC(2026, 11, 25, 9);
const routine: Routine = {
  id: "r1",
  botId: "ada",
  name: "File invoices",
  instruction: "File it",
  schedule: { kind: "every", minutes: 10 },
  scheduleText: "every 10m",
  timezone: null,
  status: "on",
  running: false,
  nextRunAt: null,
  lastRun: null,
  failing: null,
  delivery: { chat: false, channels: [] },
  result: "card",
  reportsTo: null,
  report: null,
  check: null,
  watch: null,
  onlyAfterChanges: false,
  startsWhen: {
    kind: "mail",
    from: ["kaya.test"],
    about: ["invoice"],
    condition: "we still have to pay it",
    perHour: 3,
  },
  ifMissed: "run",
  remembers: false,
  startsFrom: null,
  createdAt: 1,
  review: null,
  model: null,
  thinking: "auto",
};

test("a new routine that waits for mail looks every 10 minutes and names the senders typed", () => {
  const draft = withStart({ ...ownDraft(now, "Europe/Istanbul"), instruction: "File it" }, "mail");
  const typed = { ...draft, starts: draft.starts && { ...draft.starts, from: "a@b.test, Kaya, " } };
  const input = createInput(typed, { botId: "ada", name: "File" });
  assert.deepEqual(input?.when, { kind: "every", minutes: 10 });
  assert.equal(
    input?.startsWhen?.kind === "mail" && input.startsWhen.from?.join("|"),
    "a@b.test|Kaya",
  );
});

test("a start that lacks its address cannot be saved", () => {
  const draft = withStart({ ...ownDraft(now, "Europe/Istanbul"), instruction: "File it" }, "row");
  assert.equal(draftProblem(draft, { now, needsInstruction: true }), "start");
  assert.equal(createInput(draft, { botId: "ada", name: "File" }), null);
});

test("an unchanged start is not sent again, and one taken away is", () => {
  const draft = editDraft(routine, now);
  assert.deepEqual(updateInput(draft, routine, routine.name), { botId: "ada", routineId: "r1" });
  const byTime = updateInput(withStart(draft, null), routine, routine.name);
  assert.equal(byTime.startsWhen, null);
  assert.equal(byTime.when?.kind, "time", "the Bot does not run as often as it looked");
  const kept = draft.starts && startFields({ ...draft.starts, about: "bill" }, 3);
  assert.equal(kept?.startsWhen?.perHour, 3);
});

test("a watched page reads back into the form and names its host", () => {
  const start = startDraft({ startsWhen: null, watch: "https://www.shop.test/prices" });
  assert.equal(start?.kind, "page");
  const say = (key: string, values: object = {}) =>
    `${key.split(".").pop()}(${Object.values(values).join("|")})`;
  const either = (items: readonly string[]) => items.join("/");
  assert.equal(describeStart({ watch: start?.page ?? null }, say, either), "page(shop.test)");
  assert.equal(
    describeStart({ startsWhen: routine.startsWhen }, say, either),
    "about(mailFrom(kaya.test)|invoice)",
  );
});
