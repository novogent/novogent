import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { decision } from "@novogent/db/schema/company";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";

import type { RoutineRun } from "../schemas/routines";
import {
  forgetResult,
  leftDraft,
  readResults,
  reportOf,
  resultOf,
  saveReportsTo,
  saveResult,
  withDecisions,
} from "./results";

const ada = `b~${"a".repeat(32)}`;
const bora = `b~${"b".repeat(32)}`;
let store: TestDatabase;
beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

test("a routine shows its results as cards unless Hermes hands them to the Bot or it was set to the list", async () => {
  const { db } = store;
  const routine = (id: string, chat: boolean) => ({ botId: ada, id, delivery: { chat } });

  await saveResult(db, ada, "r1", "list");
  await saveResult(db, ada, "r2", "card");
  let stored = await readResults(db);
  assert.equal(resultOf(stored, routine("r1", false)), "list");
  assert.equal(resultOf(stored, { ...routine("r1", false), botId: bora }), "card");
  assert.equal(resultOf(stored, routine("r2", false)), "card");
  assert.equal(resultOf(stored, routine("r3", false)), "card", "a routine never set is a card");
  assert.equal(resultOf(stored, routine("r1", true)), "review", "Hermes's delivery wins");

  await saveResult(db, ada, "r1", "review");
  stored = await readResults(db);
  assert.equal(resultOf(stored, routine("r1", false)), "card");
  await saveReportsTo(db, ada, "r1", bora);
  await saveResult(db, ada, "r1", "list");
  assert.equal(reportOf(await readResults(db), ada, "r1").reportsTo, bora, "one keeps the other");
  await forgetResult(db, ada, "r1");
  await forgetResult(db, ada, "r2");

  await saveResult(db, ada, "r4", "list");
  await forgetResult(db, ada, "r4");
  assert.equal((await readResults(db)).size, 0);
});

test("a run whose only send waits as a draft did its work, also where Hermes calls it refused", async () => {
  const { db } = store;
  const createdAt = new Date(10_000);
  const sentIn = { kind: "routine", id: "r1", session: "s1", call: "c1", at: 10_000 };
  await db.insert(decision).values({
    id: "draft",
    kind: "draft",
    actorKind: "bot",
    botId: ada,
    status: "pending",
    data: { sentIn },
    createdAt,
  });
  const stored = await readResults(db);
  const reason = "Every tool call in this run was refused before it ran (by a plugin).";
  assert.equal(leftDraft(stored, ada, "r1", { reason, at: 12_000 }), true);
  assert.equal(leftDraft(stored, ada, "r1", { reason: "No credit", at: 12_000 }), false);
  assert.equal(leftDraft(stored, ada, "r2", { reason, at: 12_000 }), false);
});

const run = (
  id: string,
  startedAt: number,
  endedAt: number | null,
): RoutineRun & { botId: string } => ({
  id,
  startedAt,
  endedAt,
  outcome: endedAt === null ? "running" : "ok",
  output: "Done",
  reason: null,
  decisions: [],
  botId: ada,
});

test("a run claims the decisions its Bot brought while it went on, and none from before or after", async () => {
  const { db } = store;
  const at = (ms: number) => new Date(ms);
  await db.insert(decision).values([
    {
      id: "before",
      kind: "escalation",
      actorKind: "bot",
      botId: ada,
      status: "pending",
      createdAt: at(500),
    },
    {
      id: "during",
      kind: "escalation",
      actorKind: "bot",
      botId: ada,
      title: "Approve the audit",
      status: "pending",
      createdAt: at(1_500),
    },
    {
      id: "last-step",
      kind: "draft",
      actorKind: "bot",
      botId: ada,
      status: "settled",
      createdAt: at(4_000),
    },
    {
      id: "other-bot",
      kind: "escalation",
      actorKind: "bot",
      botId: bora,
      status: "pending",
      createdAt: at(1_500),
    },
    {
      id: "own-call",
      kind: "decision",
      actorKind: "bot",
      botId: ada,
      status: "settled",
      createdAt: at(1_600),
    },
    {
      id: "later",
      kind: "escalation",
      actorKind: "bot",
      botId: ada,
      status: "pending",
      createdAt: at(20_000),
    },
  ]);
  const [done, live] = await withDecisions(db, [run("r1", 1_000, 2_000), run("r2", 1_000, null)]);
  assert.deepEqual(done?.decisions, [
    { id: "during", title: "Approve the audit", pending: true },
    { id: "last-step", title: null, pending: false },
  ]);
  assert.deepEqual(live?.decisions, [], "a run still going claims nothing yet");
});
