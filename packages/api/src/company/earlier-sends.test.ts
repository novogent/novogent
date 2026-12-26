import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { decision } from "@novogent/db/schema/company";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import type { kanban } from "@novogent/hermes";

import { recordActions } from "./actions";
import {
  cardSendsNote,
  countSends,
  routineSendsNote,
  type SendWork,
  type SentIn,
} from "./earlier-sends";

let store: TestDatabase;
beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

const NOW = Date.UTC(2026, 11, 20, 9);
const DAY = 24 * 60 * 60 * 1000;
const CARD: SendWork = { kind: "card", id: "t-1" };

/** A send the desk let through in a run, as `holdSend` records it. */
const send = (to: string, sentIn: Partial<SentIn> & { call: string }, released = true) =>
  store.db.insert(decision).values({
    id: `d-${sentIn.call}`,
    kind: "draft",
    actorKind: "bot",
    actorId: "ada",
    botId: "ada",
    title: to,
    detail: "Our quote is $1,200.",
    status: "settled",
    createdAt: new Date(NOW),
    data: { released, sentIn: { ...CARD, session: "first", at: NOW, ...sentIn } },
  });

const ended = (call: string, outcome: "ok" | "error" | "blocked") =>
  recordActions(
    store.db,
    "ada",
    {
      actions: [
        {
          tool: "a2a_call",
          outcome,
          summary: "",
          reason: null,
          duration_ms: 1,
          at: NOW,
          session: "first",
          call,
          unattended: true,
          repeat: null,
        },
      ],
    },
    NOW,
  );

const detail = (run: { outcome: string; endedAt: number }) =>
  ({
    task: { status: "running" },
    events: [{ id: 1, kind: "claimed", payload: null, created_at: 1 }],
    runs: [
      { started_at: 1, ended_at: run.endedAt / 1000, outcome: run.outcome },
      { started_at: 2, ended_at: null },
    ],
  }) as unknown as kanban.CardDetail;

test("a card that failed after a send tells the next run what went out and what to look for", async () => {
  await send("acme", { call: "c1" });
  await ended("c1", "ok");
  await send("globex", { call: "c2" });
  await send("initech", { call: "c3" });
  await ended("c3", "blocked");
  await send("umbrella", { call: "c4" }, false);
  await send("elsewhere", { call: "c5", id: "t-2" });

  const crashed = { id: "t-1", detail: detail({ outcome: "crashed", endedAt: NOW }) };
  const told = await cardSendsNote(store.db, crashed, "second", NOW);
  const [sent = "", open = ""] = told.split("\n\n");
  assert.match(sent, /already sent[\s\S]*acme/);
  assert.match(open, /nothing says that they went out[\s\S]*globex/);
  assert.doesNotMatch(told, /initech|umbrella|elsewhere|record of what it did is gone/);
  assert.equal(await countSends(store.db, CARD), 2);
  assert.equal(
    await cardSendsNote(store.db, crashed, "first", NOW),
    "",
    "its own sends are no news",
  );
});

test("an attempt whose record is gone leaves its effects unknown, one that ended itself does not", async () => {
  const old = NOW - 8 * DAY;
  const told = (outcome: string, endedAt: number) =>
    cardSendsNote(store.db, { id: "t-1", detail: detail({ outcome, endedAt }) }, null, NOW);
  assert.match(await told("crashed", old), /effects are unknown/);
  assert.equal(await told("blocked", old), "");
  assert.equal(await told("crashed", NOW), "");
});

test("a routine's second run hears only what the failed run sent", async () => {
  const routine = { kind: "routine", id: "job1" } as const;
  await send("last week", { ...routine, call: "r1", at: NOW - 7 * DAY });
  await send("today", { ...routine, call: "r2" });
  const told = await routineSendsNote(
    store.db,
    "job1",
    { failedAt: NOW - 1000, session: "second" },
    NOW,
  );
  assert.match(told, /today/);
  assert.doesNotMatch(told, /last week/);
});
