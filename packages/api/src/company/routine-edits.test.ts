import assert from "node:assert/strict";
import { test } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";

import type { Routine } from "../schemas/routines";
import { listAudit, NotUndoable } from "./audit";
import { changeBack, editOf, recordEdit, replacedRoutine } from "./routine-edits";

const BOT = "b~11111111111111111111111111111111";
const ACTOR = { kind: "bot" as const, id: BOT };

const routine: Routine = {
  id: "r1",
  botId: BOT,
  name: "Price check",
  instruction: "Look for changes",
  schedule: { kind: "every", minutes: 60 },
  scheduleText: "every 60m",
  timezone: null,
  status: "on",
  running: false,
  nextRunAt: null,
  lastRun: null,
  failing: null,
  delivery: { chat: true, channels: [] },
  result: "card",
  reportsTo: null,
  report: null,
  check: null,
  watch: null,
  ifMissed: "run",
  remembers: false,
  startsFrom: null,
  onlyAfterChanges: false,
  createdAt: null,
  review: null,
  model: null,
  thinking: "auto",
};

test("a Bot's change is listed by its fields and brings back only what it changed", async (t) => {
  const { db, close } = createTestDatabase();
  t.after(close);
  const after: Routine = {
    ...routine,
    schedule: { kind: "every", minutes: 360 },
    check: { file: "checks/price.py", args: [], managed: true, changed: false },
  };
  await recordEdit(db, ACTOR, routine, after);
  const [entry] = (await listAudit(db, { limit: 5 })).entries;
  assert.ok(entry?.subject === "routineEdit" && entry.undoable);
  assert.deepEqual(entry.fields, ["when", "check"]);
  const replaced = await replacedRoutine(db, entry.id);
  assert.ok(replaced);
  assert.deepEqual(changeBack(entry.id, replaced, editOf(after)), {
    fields: { when: { kind: "every", minutes: 60 }, check: null },
    on: null,
  });
  // A person renamed it since, which the undo must not run over.
  assert.throws(
    () => changeBack(entry.id, replaced, editOf({ ...after, name: "Prices" })),
    NotUndoable,
  );
});
