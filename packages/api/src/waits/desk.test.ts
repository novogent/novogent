import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";

import { readWaitMark } from "../company/decision-mark";
import { WAITS_MAX } from "../schemas/waits";
import { TooManyWaits, WaitDesk, WaitNotFound, WaitTimeRefused, type Looked } from "./desk";

// What a Bot waits for in a chat, through the desk the server starts: when the chat goes on, what
// the Bot is told, and what ends a wait.

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const chat = { botId: "ada", topic: null };
const turn = { ...chat, userId: "user-1" };
const card = { kind: "card" as const, cardId: "t-1", states: ["done"] };

let store: TestDatabase;
let at: number;
let looked: Looked;
let may: "go" | "held" | "gone";
let sent: { userId: string; text: string }[];
let fails: boolean;
let desk: WaitDesk;

beforeEach(async () => {
  store = createTestDatabase();
  await store.db.insert(user).values({ id: "user-1", name: "Deniz", email: "deniz@example.test" });
  at = Date.UTC(2026, 11, 2, 9, 0);
  looked = "not";
  may = "go";
  sent = [];
  fails = false;
  desk = new WaitDesk({
    db: store.db,
    look: async () => looked,
    may: async () => may,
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

test("a person who may no longer use the chat gets no turn there", async () => {
  await wait();
  looked = "met";
  may = "gone";
  await desk.look();
  assert.equal(sent.length, 0);
  assert.equal((await desk.list(chat)).ended[0]?.end, "gone");
});
