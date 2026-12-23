import assert from "node:assert/strict";
import { test } from "node:test";

import type { ActiveSession } from "@novogent/hermes";

import { lastOf, readAtRest, workOf } from "./roster";

// What the roster makes of the rows Hermes's `session.active_list` and `profiles.list` answered
// with at version 0.23.4: a Bot's work outside its Bot Chat, and when that chat last moved.

const NOW = 1_800_000_000_000;

const session = (over: Partial<ActiveSession> & { id: string }): ActiveSession => ({
  botChat: false,
  personChat: false,
  status: "working",
  source: "local",
  title: null,
  ...over,
});

test("routine runs, group turns and chats in other apps become work items, waiting ones first", () => {
  const work = workOf({
    sessions: [
      session({ id: "chat", botChat: true, title: "Bot Chat" }),
      session({ id: "run", source: "cron" }),
      session({ id: "review", source: "cron" }),
      session({ id: "room", source: "bot_room", title: "Group: g-sales" }),
      session({ id: "tg", source: "telegram", title: "Ayla", status: "waiting" }),
      session({ id: "rest", source: "cron", status: "idle" }),
    ],
    worker: null,
    cards: [],
    routines: new Map([
      ["run", { name: "Daily report", review: null }],
      ["review", { name: "Weekly review", review: "weekly_review" }],
    ]),
    now: NOW,
  });
  const routine = { groupId: null, source: null, waiting: false } as const;
  assert.deepEqual(work, [
    {
      kind: "chat",
      title: "Ayla",
      groupId: null,
      source: "telegram",
      waiting: true,
      session: "tg",
    },
    { kind: "routine", title: "Daily report", review: null, ...routine },
    { kind: "routine", title: "Weekly review", review: "weekly_review", ...routine },
    { kind: "group", title: null, groupId: "g-sales", source: null, waiting: false },
  ]);
});

test("a topic titled like a group is a chat of its own session, never the group's work", () => {
  const work = workOf({
    sessions: [session({ id: "t1", source: "desktop", title: "Group: g-sales" })],
    worker: null,
    cards: [],
    routines: new Map(),
    now: NOW,
  });
  assert.partialDeepStrictEqual(work, [{ kind: "chat", groupId: null, session: "t1" }]);
});

test("a routine run is listed before its name is known, and a quiet task worker is not at work", () => {
  const unnamed = workOf({
    sessions: [session({ id: "run", source: "cron" })],
    worker: { title: "Competitor scan", last_active: (NOW - 120_000) / 1000 },
    cards: [],
    routines: new Map(),
    now: NOW,
  });
  assert.deepEqual(unnamed, [
    { kind: "routine", title: null, review: null, groupId: null, source: null, waiting: false },
  ]);

  const working = workOf({
    sessions: [],
    worker: { title: " Competitor scan ", last_active: (NOW - 10_000) / 1000 },
    cards: [],
    routines: new Map(),
    now: NOW,
  });
  assert.deepEqual(working, [
    {
      kind: "task",
      title: "Competitor scan",
      groupId: null,
      source: null,
      waiting: false,
      card: null,
    },
  ]);
});

test("a task worker names the running card titled after it, with the board's progress, and no other", () => {
  const worker = { title: "Weekly report", last_active: (NOW - 10_000) / 1000 };
  const report = { id: "t_report", title: "Weekly report", progress: { done: 3, total: 5 } };
  const stock = { id: "t_stock", title: "Stock count", progress: null };
  const task = (cards: (typeof report | typeof stock)[]) =>
    workOf({ sessions: [], worker, cards, routines: new Map(), now: NOW })[0];
  assert.deepEqual(task([stock, report]), {
    kind: "task",
    title: "Weekly report",
    groupId: null,
    source: null,
    waiting: false,
    card: { id: "t_report", title: "Weekly report", progress: { done: 3, total: 5 } },
  });
  const unmatched = task([stock, { ...stock, id: "t_other" }]);
  assert.ok(unmatched?.kind === "task" && unmatched.card === null, "two other cards name none");
});

test("a Bot with no sessions, or only its Bot Chat, has no work elsewhere", () => {
  assert.deepEqual(
    workOf({ sessions: [], worker: undefined, cards: [], routines: new Map(), now: NOW }),
    [],
  );
  assert.deepEqual(
    workOf({
      sessions: [session({ id: "chat", botChat: true, title: "Bot Chat", status: "waiting" })],
      worker: null,
      cards: [],
      routines: new Map(),
      now: NOW,
    }),
    [],
  );
});

test("a reply seen ending moves the chat even when Hermes's activity stamp lags behind it", () => {
  const chat = { preview: "Fake reply", last_active: 1_796_061_832.016, message_count: 4 };
  assert.deepEqual(lastOf(chat, 0), { text: "Fake reply", at: 1_796_061_832_016 });
  assert.deepEqual(lastOf(chat, 1_796_061_880_500), { text: "Fake reply", at: 1_796_061_880_500 });
  assert.deepEqual(
    lastOf({ ...chat, last_active: 1_796_061_900 }, 1_796_061_880_500),
    { text: "Fake reply", at: 1_796_061_900_000 },
    "a newer stamp from Hermes wins",
  );
  const stop = 1_796_061_832_100;
  assert.equal(lastOf(chat, 0, stop)?.stopped, true, "what a stop left is marked");
  assert.equal(
    lastOf({ ...chat, last_active: 1_796_061_900 }, 0, stop)?.stopped,
    undefined,
    "a message stored later is not the stopped reply",
  );
  assert.equal(lastOf({ ...chat, message_count: 0 }, 1_796_061_880_500), null);
  assert.equal(lastOf(null, 0), null);
});

test("a stored read asked during a reply, or before its start or end arrived, is not a resting one", () => {
  const rest = { running: false, startedAt: NOW - 9_000, endedAt: NOW - 5_000 };
  assert.equal(readAtRest(rest, NOW), true);
  assert.equal(readAtRest({ ...rest, running: true, startedAt: NOW - 1_000 }, NOW), false);
  assert.equal(
    readAtRest({ ...rest, startedAt: NOW - 1_000, endedAt: NOW + 400 }, NOW),
    false,
    "the reply ended after the read was asked: the read may hold the person's message",
  );
  assert.equal(
    readAtRest({ ...rest, startedAt: NOW + 50 }, NOW),
    false,
    "a reply started while the read was out",
  );
  assert.equal(readAtRest({ running: false, startedAt: 0, endedAt: 0 }, NOW), true);
});
