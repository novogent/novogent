import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { testConversation, testPerson } from "../access/access.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { appRouter } from "../routers/index";
import { LaterDesk, type LaterOutcome } from "./desk";
import { outcomeOf } from "./send";

const HOUR = 3_600_000;
const START = Date.UTC(2026, 11, 2, 7, 0);

let store: TestDatabase;
let ada: string;
beforeEach(async () => {
  store = createTestDatabase();
  const hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  ada = botIdOf(hub, "ada");
  await testPerson(store.db, "deniz", { on: [ada] });
});
afterEach(() => store.close());

/** A desk whose clock the test moves; `went` holds what it sent, with the files' words. */
function deskWith(outcome: () => LaterOutcome) {
  const clock = { now: START };
  const went: { text: string; files: string[] }[] = [];
  const make = () =>
    new LaterDesk({
      db: store.db,
      now: () => clock.now,
      send: async (message) => {
        const files = await message.files();
        went.push({
          text: message.text,
          files: files.map(({ bytes }) => new TextDecoder().decode(bytes)),
        });
        return outcome();
      },
    });
  return { clock, went, make };
}

test("a message goes at its time with its files, in the order set, and is then let go", async () => {
  const { clock, went, make } = deskWith(() => ({ kind: "sent" }));
  const desk = make();
  const file = await desk.attach("deniz", new File(["the numbers"], "numbers.txt"));
  await desk.set("deniz", { chat: ada, text: "Second", files: [], sendAt: START + 2 * HOUR });
  await desk.set("deniz", { chat: ada, text: "First", files: [file.id], sendAt: START + HOUR });
  await desk.start();
  assert.deepEqual(went, []);

  clock.now = START + 2 * HOUR;
  await desk.start();
  desk.stop();
  assert.deepEqual(went, [
    { text: "First", files: ["the numbers"] },
    { text: "Second", files: [] },
  ]);
  // The first is an hour past its time, which its writer is told.
  assert.deepEqual(
    (await desk.list("deniz")).map(({ text, state }) => ({ text, state })),
    [{ text: "First", state: "late" }],
  );
});

test("a message that cannot go stays with the reason, and waits again with a new time", async () => {
  let outcome: LaterOutcome = { kind: "problem", problem: "paused" };
  const { clock, went, make } = deskWith(() => outcome);
  const desk = make();
  const { id } = await desk.set("deniz", {
    chat: ada,
    text: "The offer",
    files: [],
    sendAt: START + HOUR,
  });
  // What setting it began is over before the clock moves.
  await desk.start();
  clock.now = START + HOUR;
  await desk.start();
  const [kept] = await desk.list("deniz");
  assert.equal(kept?.state, "unsent");
  assert.equal(kept?.problem, "paused");
  assert.equal(went.length, 1);

  outcome = { kind: "sent" };
  await desk.change("deniz", id, { sendAt: clock.now + HOUR });
  await desk.start();
  clock.now += HOUR;
  await desk.start();
  desk.stop();
  assert.equal(went.length, 2);
  assert.deepEqual(await desk.list("deniz"), []);
});

test("a message more than a day past its time is kept instead of sent", async () => {
  const { clock, went, make } = deskWith(() => ({ kind: "sent" }));
  const desk = make();
  await desk.set("deniz", { chat: ada, text: "Good morning", files: [], sendAt: START + HOUR });
  clock.now = START + 26 * HOUR;
  await desk.start();
  desk.stop();
  assert.deepEqual(went, []);
  assert.equal((await desk.list("deniz"))[0]?.problem, "missed");
});

/** A desk whose Bot works or not as `bot.works` says. */
function heldDesk() {
  const clock = { now: START };
  const bot = { works: false };
  const went: string[] = [];
  const desk = new LaterDesk({
    db: store.db,
    now: () => clock.now,
    mayWork: async () => bot.works,
    send: async ({ text }) => {
      went.push(text);
      return { kind: "sent" };
    },
  });
  return { clock, bot, went, desk };
}

test("messages to a stopped Bot go in order once it may work, without being called late", async () => {
  const { clock, bot, went, desk } = heldDesk();
  await desk.set("deniz", { chat: ada, text: "First", files: [] });
  clock.now += 1000;
  await desk.set("deniz", { chat: ada, text: "Second", files: [] });
  clock.now += HOUR;
  await desk.start();
  assert.deepEqual(went, []);
  assert.deepEqual(
    (await desk.list("deniz")).map(({ state }) => state),
    ["held", "held"],
  );
  bot.works = true;
  await desk.start();
  desk.stop();
  assert.deepEqual(went, ["First", "Second"]);
  assert.deepEqual(await desk.list("deniz"), []);
});

test("a held message that cannot go yet keeps what was written after it behind it", async () => {
  let outcome: LaterOutcome = { kind: "again" };
  const { clock, went, make } = deskWith(() => outcome);
  const desk = make();
  await desk.set("deniz", { chat: ada, text: "First", files: [] });
  clock.now += 1000;
  await desk.set("deniz", { chat: ada, text: "Second", files: [] });
  const texts = () => went.map(({ text }) => text);
  await desk.start();
  assert.deepEqual(texts(), ["First"]);
  outcome = { kind: "sent" };
  clock.now += HOUR;
  await desk.start();
  desk.stop();
  assert.deepEqual(texts(), ["First", "First", "Second"]);
});

test("a message held for more than a day asks its writer first, and a group's needs a time", async () => {
  const { clock, bot, went, desk } = heldDesk();
  await desk.set("deniz", { chat: ada, text: "For today's meeting", files: [] });
  clock.now += 25 * HOUR;
  bot.works = true;
  await desk.start();
  const [kept] = await desk.list("deniz");
  assert.deepEqual([kept?.state, kept?.problem, went], ["unsent", "old", []]);
  assert.equal(await desk.sendNow("deniz", kept?.id ?? ""), null);
  desk.stop();
  assert.deepEqual(went, ["For today's meeting"]);
  await assert.rejects(desk.set("deniz", { chat: "group/g1", text: "Hello", files: [] }));
});

test("a try the server broke off in a Bot's chat is never repeated by itself", async () => {
  const { clock, went, make } = deskWith(() => ({ kind: "sent" }));
  const breaks = new LaterDesk({
    db: store.db,
    now: () => clock.now,
    send: () => new Promise(() => undefined),
  });
  const { id } = await breaks.set("deniz", {
    chat: ada,
    text: "Once",
    files: [],
    sendAt: START + HOUR,
  });
  void breaks.sendNow("deniz", id);
  while ((await breaks.list("deniz"))[0]?.state !== "sending")
    await new Promise((resolve) => setTimeout(resolve, 5));

  const desk = make();
  await desk.start();
  desk.stop();
  assert.deepEqual(went, []);
  assert.equal((await desk.list("deniz"))[0]?.problem, "unknown");
});

test("a try that throws leaves the message with its writer, not on its way", async () => {
  const { clock, make } = deskWith(() => {
    throw new Error("The database is locked");
  });
  const desk = make();
  const { id } = await desk.set("deniz", {
    chat: ada,
    text: "The offer",
    files: [],
    sendAt: START + HOUR,
  });
  clock.now = START + HOUR;
  await desk.start();
  const [kept] = await desk.list("deniz");
  assert.deepEqual([kept?.state, kept?.problem], ["unsent", "unknown"]);
  assert.equal(await desk.sendNow("deniz", id), "unknown");
  desk.stop();
  assert.equal((await desk.list("deniz"))[0]?.state, "unsent");
});

test("refusals of a chat become the reason its writer reads", () => {
  assert.deepEqual(outcomeOf(new ORPCError("FORBIDDEN")), { kind: "problem", problem: "gone" });
  assert.deepEqual(outcomeOf(new ORPCError("BUDGET_STOPPED", { status: 409 })), {
    kind: "problem",
    problem: "budget",
  });
  assert.equal(outcomeOf(new Error("socket closed")), null);
});

test("a message for later is its writer's alone and only for a chat they are in", async () => {
  const { later } = appRouter;
  const as = (session: Context["session"]) => ({
    context: {
      session,
      db: store.db,
      trustedOrigins: [],
      hermes: () => Promise.reject(new Error("Setting a message never reaches Hermes")),
    } satisfies Context,
  });
  const mert = as(await testPerson(store.db, "mert", { on: [ada] }));
  const ela = as(await testPerson(store.db, "ela", { on: [] }));
  await testConversation(store.db, "mert", ada);
  const message = { chat: ada, text: "Later", files: [], sendAt: Date.now() + HOUR };
  const { id } = await call(later.set, message, mert);
  assert.deepEqual((await call(later.list, undefined, ela)).messages, []);

  const refusedAs = (code: string) => (error: unknown) =>
    error instanceof ORPCError && error.code === code;
  await assert.rejects(call(later.remove, { id }, ela), refusedAs("NOT_FOUND"));
  await assert.rejects(call(later.set, message, ela), refusedAs("NOT_FOUND"));

  await call(later.remove, { id }, mert);
  assert.deepEqual((await call(later.list, undefined, mert)).messages, []);
  await call(later.restore, { id }, mert);
  assert.equal((await call(later.list, undefined, mert)).messages[0]?.text, "Later");
});
