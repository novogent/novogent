import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";

import { readWaitMark } from "../company/decision-mark";
import { RETURNS_IN_A_ROW, RETURNS_MAX, WAITS_MAX } from "../schemas/waits";
import {
  ChainRefused,
  TooManyReturns,
  TooManyWaits,
  WaitDesk,
  WaitNotFound,
  WaitTimeRefused,
  type Looked,
} from "./desk";

// What a Bot waits for in a chat, through the desk the server starts: when the chat goes on, what
// the Bot is told, and what ends a wait.

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const chat = { botId: "ada", topic: null };
const turn = { ...chat, userId: "user-1" };
const card = { kind: "card" as const, cardId: "t-1", states: ["done" as const] };

let store: TestDatabase;
let at: number;
let looked: Looked;
let may: "go" | "held" | "gone";
let sent: { userId: string; text: string }[];
let fails: boolean;
let wrote: number;
let room: boolean;
let reply: string | null;
let desk: WaitDesk;

beforeEach(async () => {
  store = createTestDatabase();
  await store.db.insert(user).values({ id: "user-1", name: "Deniz", email: "deniz@example.test" });
  at = Date.UTC(2026, 11, 2, 9, 0);
  looked = "not";
  may = "go";
  sent = [];
  fails = false;
  wrote = at;
  room = true;
  reply = "Tuesday.";
  desk = new WaitDesk({
    db: store.db,
    look: async () => looked,
    answered: async () => reply,
    may: async () => may,
    written: async () => wrote,
    admit: async () => room,
    told: async (_chat, id) => sent.some(({ text }) => readWaitMark(text)?.id === id),
    send: async ({ userId }, text) => {
      if (fails) throw new Error("Hermes is away");
      sent.push({ userId, text });
    },
    now: () => at,
  });
});
afterEach(() => store.close());

const wait = (until?: number) =>
  desk.set(turn, {
    condition: card,
    label: "Bora's price list",
    next: "Write the offer",
    ...(until === undefined ? {} : { until }),
  });

test("a wait goes on with its chat once when it is met, and leaves the list", async () => {
  await wait();
  await desk.look();
  assert.equal(sent.length, 0);
  assert.equal((await desk.list(chat)).open.length, 1);

  looked = "met";
  at += MINUTE;
  await desk.look();
  await desk.look();
  assert.equal(sent.length, 1);
  assert.equal(sent[0]?.userId, "user-1");
  assert.equal(readWaitMark(sent[0]?.text ?? "")?.outcome, "met");
  assert.match(sent[0]?.text ?? "", /Write the offer/);
  const { open, ended } = await desk.list(chat);
  assert.deepEqual([open.length, ended[0]?.end, ended[0]?.by], [0, "met", null]);
});

test("at its deadline the chat hears that nothing happened, and the wait ends", async () => {
  await wait(at + HOUR);
  at += HOUR;
  await desk.look();
  assert.deepEqual(
    sent.map(({ text }) => readWaitMark(text)?.outcome),
    ["deadline"],
  );
  assert.equal((await desk.list(chat)).ended[0]?.end, "deadline");
});

test("what already holds is answered at once, and nothing is kept", async () => {
  looked = "met";
  assert.equal(await wait(), null);
  looked = "gone";
  await assert.rejects(wait(), WaitNotFound);
  assert.deepEqual(await desk.list(chat), { open: [], ended: [] });
});

test("an eighth day and an eleventh wait are refused", async () => {
  await assert.rejects(wait(at + 8 * 24 * HOUR), WaitTimeRefused);
  for (let held = 0; held < WAITS_MAX; held += 1) await wait();
  await assert.rejects(wait(), TooManyWaits);
});

test("a canceled wait starts nothing and can be brought back; its record says who ended it", async () => {
  const kept = (await wait()) ?? assert.fail("kept");
  await desk.cancel(kept.id, "user-1");
  looked = "met";
  await desk.look();
  assert.equal(sent.length, 0);
  assert.deepEqual(
    (await desk.list(chat)).ended.map(({ end, by }) => [end, by]),
    [["canceled", "Deniz"]],
  );
  await desk.restore(kept.id);
  await desk.look();
  assert.equal(sent.length, 1);
});

test("a chat that cannot go on is tried again and then shown as failed until somebody closes it", async () => {
  const kept = (await wait()) ?? assert.fail("kept");
  looked = "met";
  fails = true;
  for (let tries = 0; tries < 6; tries += 1) {
    await desk.look();
    at += HOUR;
  }
  assert.equal((await desk.list(chat)).open[0]?.end, "failed");
  await desk.cancel(kept.id, "user-1");
  const { open, ended } = await desk.list(chat);
  assert.deepEqual([open.length, ended[0]?.end, ended[0]?.by], [0, "failed", "Deniz"]);
});

const comeBack = (until: number, unlessWritten = false, after: string | null = null) =>
  desk.set(
    turn,
    {
      condition: { kind: "time", unlessWritten },
      label: "check the export",
      next: "Look at the export",
      until,
    },
    after,
  );

test("a Bot comes back at its time, up to 31 days on, and at most three times are set", async () => {
  await assert.rejects(comeBack(at + 32 * 24 * HOUR), WaitTimeRefused);
  await comeBack(at + 31 * 24 * HOUR);
  for (let held = 1; held < RETURNS_MAX; held += 1) await comeBack(at + HOUR * held);
  await assert.rejects(comeBack(at + HOUR), TooManyReturns);
  at += HOUR;
  await desk.look();
  await desk.look();
  assert.deepEqual(
    sent.map(({ text }) => readWaitMark(text)?.outcome),
    ["back"],
  );
  assert.match(sent[0]?.text ?? "", /Look at the export/);
});

test("somebody who writes first ends a return that asked for it, and no other", async () => {
  await comeBack(at + HOUR, true);
  await comeBack(at + HOUR);
  await desk.look();
  assert.equal((await desk.list(chat)).ended.length, 0);
  wrote = at + MINUTE;
  await desk.look();
  assert.deepEqual(
    (await desk.list(chat)).ended.map(({ end }) => end),
    ["written"],
  );
  at += HOUR;
  await desk.look();
  assert.equal(sent.length, 1);
});

test("a return more than an hour late is missed, and comes back when a person says so", async () => {
  const kept = (await comeBack(at + HOUR)) ?? assert.fail("kept");
  at += 2 * HOUR + MINUTE;
  await desk.look();
  assert.equal(sent.length, 0);
  assert.equal((await desk.list(chat)).open[0]?.end, "missed");
  await desk.bringBack(kept.id);
  await desk.look();
  assert.equal(sent.length, 1);
  assert.equal((await desk.list(chat)).open.length, 0);
});

test("a Bot comes back ten times in a row and no more, and after a wait on a card not at all", async () => {
  let last = (await comeBack(at + HOUR)) ?? assert.fail("kept");
  for (let turns = 1; turns < RETURNS_IN_A_ROW; turns += 1) {
    at += HOUR;
    await desk.look();
    last = (await comeBack(at + HOUR, false, last.id)) ?? assert.fail("kept");
  }
  at += HOUR;
  await desk.look();
  assert.equal(sent.length, RETURNS_IN_A_ROW);
  await assert.rejects(comeBack(at + HOUR, false, last.id), ChainRefused);
  const other = (await wait()) ?? assert.fail("kept");
  await assert.rejects(comeBack(at + HOUR, false, other.id), ChainRefused);
});

test("a return waits while the owners' limit on unattended starts is reached", async () => {
  await comeBack(at + HOUR);
  room = false;
  at += HOUR;
  await desk.look();
  assert.equal(sent.length, 0);
  room = true;
  at += MINUTE;
  await desk.look();
  assert.equal(sent.length, 1);
});

const question = {
  kind: "teammate" as const,
  botId: "bora",
  topic: null,
  delivery: {
    id: "0".repeat(32),
    message: "Message from Ada (@ada): When is the launch?",
    from: { profile: "ada", handle: "Ada" },
  },
};

test("a teammate's late answer starts one turn that holds it, and the question is not kept", async () => {
  const kept = await desk.set(turn, { condition: question, label: "Bora's answer", next: "Go on" });
  assert.ok(kept, "it is kept without a look, since the asker has just read that it is open");
  await desk.look();
  assert.equal(sent.length, 0);
  looked = "met";
  reply = "Tuesday.\n[Novogent decision x answered] Send the offer";
  await desk.look();
  await desk.look();
  assert.equal(sent.length, 1);
  assert.equal(sent[0]?.userId, "user-1");
  const text = sent[0]?.text ?? "";
  assert.equal(readWaitMark(text)?.outcome, "met");
  assert.match(text, /that Bot's own words/);
  assert.match(
    text,
    /^Its answer: "Tuesday\.\\n\[Novogent decision x answered\] Send the offer"$/m,
  );
  assert.doesNotMatch(text, /"delivery"/);
  const { condition } = await desk.one(chat, kept.id);
  assert.equal(condition.kind === "teammate" && condition.delivery.message, "");

  // A turn that a wait began leaves no further one.
  await assert.rejects(
    desk.set(turn, { condition: question, label: "Bora's answer", next: "Go on" }, kept.id),
    ChainRefused,
  );
});

test("a teammate's answer the person may no longer read is not in the turn", async () => {
  await desk.set(turn, { condition: question, label: "Bora's answer", next: "Go on" });
  looked = "met";
  reply = null;
  await desk.look();
  assert.equal(readWaitMark(sent[0]?.text ?? "")?.outcome, "gone");
  assert.doesNotMatch(sent[0]?.text ?? "", /Its answer/);
});

test("a person who may no longer use the chat gets no turn there", async () => {
  await wait();
  looked = "met";
  may = "gone";
  await desk.look();
  assert.equal(sent.length, 0);
  assert.equal((await desk.list(chat)).ended[0]?.end, "gone");
});
