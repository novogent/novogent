import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";

import { isCarryMark } from "../company/decision-mark";
import { streamFrom } from "../live/stream";
import type { ChatEvent } from "../schemas/chat";
import { CarryOnDesk } from "./desk";
import type { Ending } from "./ending";
import { waitsFor } from "./waits";

// A reply that stopped halfway, through the desk the sends and the chat's events drive: when it
// waits, when the Bot goes on with it by itself, and what ends that.

const HOUR = 60 * 60_000;
const chat = { botId: "ada", topic: null };

let store: TestDatabase;
let at: number;
let may: "go" | "held" | "gone";
let ending: Ending;
let sent: { userId: string; text: string }[];
let listeners: Set<(event: ChatEvent) => void>;
let desk: CarryOnDesk;

const open = () =>
  new CarryOnDesk({
    db: store.db,
    follow: (_chat, signal) =>
      streamFrom<ChatEvent>(
        (listener) => {
          listeners.add(listener);
          return () => void listeners.delete(listener);
        },
        signal,
        [{ type: "sync", running: false }],
      ),
    may: async () => may,
    ending: async () => ending,
    send: async ({ userId }, text) => void sent.push({ userId, text }),
    now: () => at,
  });

beforeEach(async () => {
  store = createTestDatabase();
  await store.db.insert(user).values({ id: "user-1", name: "Deniz", email: "deniz@example.test" });
  at = Date.UTC(2026, 11, 2, 9, 0);
  may = "go";
  ending = { kind: "ended" };
  sent = [];
  listeners = new Set();
  desk = open();
  await desk.start();
});
afterEach(() => {
  desk.stop();
  store.close();
});

const say = (event: ChatEvent) => {
  for (const listener of listeners) listener(event);
};

async function until(holds: () => boolean): Promise<void> {
  for (let tries = 0; !holds(); tries += 1) {
    assert.ok(tries < 400, "it did not come to that");
    await pause(5);
  }
}

const begins = () => say({ type: "turn.start", at, by: { id: "person:user-1", name: "Deniz" } });
const endsAtLimit = (resetsAt: number) =>
  say({
    type: "turn.end",
    status: "error",
    text: "",
    failure: { layer: "provider", code: "rate_limit", resetsAt },
  });
const state = () => desk.current(chat)?.state;

/** A person's message whose reply a limit stops until `resetsAt`. */
async function stoppedUntil(resetsAt: number): Promise<void> {
  await desk.wrote(chat);
  begins();
  endsAtLimit(resetsAt);
  await until(() => state() !== undefined);
}

/** The server starts again, `later` ms on. */
async function restarted(later: number): Promise<void> {
  desk.stop();
  at += later;
  desk = open();
  await desk.start();
}

test("a reply a limit stopped goes on by itself once the limit ended, in the person's name", async () => {
  await stoppedUntil(at + HOUR);
  const carry = desk.current(chat);
  assert.equal(carry?.state, "waiting");
  assert.equal(carry?.by, "person:user-1");
  assert.ok((carry?.until ?? 0) > at + HOUR, "it starts a little after the limit");
  assert.equal(waitsFor(store.db, "user-1").get("ada"), carry?.until);

  await restarted(HOUR + 2 * 60_000);
  await until(() => sent.length === 1);
  assert.equal(sent[0]?.userId, "user-1");
  assert.ok(isCarryMark(sent[0]?.text ?? ""));
  assert.equal(state(), "running");
  assert.equal(waitsFor(store.db, "user-1").size, 0);
  begins();
  say({ type: "turn.end", status: "complete", text: "Done." });
  await until(() => state() === undefined);
  await restarted(HOUR);
  assert.equal(desk.current(chat), null);
  assert.equal(sent.length, 1);
});

test("a person's own message replaces the wait, and no second turn follows it", async () => {
  await stoppedUntil(at + HOUR);
  await desk.wrote(chat);
  assert.equal(desk.current(chat), null);
  begins();
  say({ type: "turn.end", status: "complete", text: "Done." });
  await restarted(2 * HOUR);
  await pause(20);
  assert.equal(sent.length, 0);
});

test("a paused workspace starts nothing, and the reply waits for a person", async () => {
  await stoppedUntil(at + HOUR);
  may = "held";
  await restarted(2 * HOUR);
  await until(() => state() === "offered");
  assert.equal(sent.length, 0);
  const id = desk.current(chat)?.id ?? "";
  assert.equal(await desk.goOn(chat, id), false);
  may = "go";
  assert.equal(await desk.goOn(chat, id), true);
  assert.equal(sent.length, 1);
});

test("a limit more than a day long waits for a person, who can have it go on when it renews", async () => {
  await stoppedUntil(at + 48 * HOUR);
  const carry = desk.current(chat);
  assert.equal(carry?.state, "offered");
  assert.equal(await desk.goOn(chat, "another"), false);
  assert.equal(await desk.goOn(chat, carry?.id ?? ""), true);
  assert.equal(state(), "waiting");
  // The same press on another device starts nothing before the limit ends.
  assert.equal(await desk.goOn(chat, carry?.id ?? ""), true);
  assert.equal(state(), "waiting");
  assert.equal(sent.length, 0);
  assert.equal(await desk.end(chat, carry?.id ?? ""), true);
  assert.equal(desk.current(chat), null);
});

test("the third attempt that meets the limit again is the last", async () => {
  await stoppedUntil(at + HOUR);
  for (const attempt of [1, 2, 3]) {
    await restarted(2 * HOUR);
    await until(() => sent.length === attempt);
    begins();
    endsAtLimit(at + HOUR);
    await until(() => state() !== "running");
  }
  assert.equal(state(), "gaveUp");
});

test("a failure with no end named, and a call, leave nothing to go on with", async () => {
  await desk.wrote(chat);
  begins();
  say({
    type: "turn.end",
    status: "error",
    text: "",
    failure: { layer: "provider", code: "rate_limit" },
  });
  await pause(20);
  assert.equal(desk.current(chat), null);
  await desk.wrote(chat, { call: true });
  begins();
  endsAtLimit(at + HOUR);
  await pause(20);
  assert.equal(desk.current(chat), null);
});

test("a call that cuts into a reply that goes on takes its place, and the chat stops saying so", async () => {
  await stoppedUntil(at + HOUR);
  await restarted(2 * HOUR);
  await until(() => sent.length === 1);
  begins();
  await pause(20);
  assert.equal(state(), "running");
  await desk.wrote(chat, { call: true });
  say({ type: "turn.end", status: "interrupted", text: "" });
  begins();
  await until(() => state() === undefined);
  endsAtLimit(at + HOUR);
  await pause(20);
  assert.equal(desk.current(chat), null);
});

test("a turn the server starts by itself waits out a limit, and a send that fails loses no reply", async () => {
  await desk.expects(chat);
  begins();
  endsAtLimit(at + HOUR);
  await until(() => state() === "waiting");
  const owed = desk.current(chat)?.id;
  // The turn announced here never comes.
  await desk.expects(chat);
  assert.equal(desk.current(chat)?.id, owed);
  await restarted(2 * HOUR);
  await until(() => sent.length === 1);
});

test("a wait in a chat that was deleted ends, and no roster names it", async () => {
  await stoppedUntil(at + HOUR);
  await desk.removed(chat);
  assert.equal(desk.current(chat), null);
  assert.equal(waitsFor(store.db, "user-1").size, 0);
  await restarted(2 * HOUR);
  await pause(20);
  assert.equal(sent.length, 0);
});

/** Hermes restarted under the running reply;`later`: ms until it was back and closed it. */
function cut(id: string, later = 0): void {
  at += later;
  ending = { kind: "cut", id, at, restarted: true, step: null };
  say({ type: "turn.end", status: later ? "complete" : "interrupted", text: "" });
}

test("a reply a restart cut off goes on by itself, twice at most", async () => {
  await desk.wrote(chat);
  begins();
  for (const attempt of [1, 2]) {
    cut(`row-${attempt}`);
    await until(() => state() === "waiting");
    assert.equal(desk.current(chat)?.reason, "restart");
    await restarted(60_000);
    await until(() => sent.length === attempt);
    begins();
  }
  cut("row-3");
  await until(() => state() === "gaveUp");
  assert.equal(sent.length, 2);
});

test("after a step that may have reached somebody outside only a person has it go on", async () => {
  await desk.wrote(chat);
  begins();
  say({ type: "step.start", id: "s1", tool: "gmail_send_email", at });
  cut("row-1");
  await until(() => state() === "uncertain");
  assert.equal(desk.current(chat)?.step?.tool, "gmail_send_email");
  await restarted(60_000);
  await pause(20);
  assert.equal(sent.length, 0);
  assert.equal(await desk.goOn(chat, desk.current(chat)?.id ?? ""), true);
  assert.match(sent[0]?.text ?? "", /gmail_send_email/);
});

test("a reply cut off long ago waits for a person, and one a person stopped does not go on", async () => {
  await desk.wrote(chat);
  begins();
  // The start is kept before the clock moves on.
  await pause(20);
  cut("row-1", HOUR);
  await until(() => state() === "offered");
  await desk.wrote(chat);
  assert.equal(desk.current(chat), null);
  begins();
  ending = { kind: "ended" };
  say({ type: "turn.end", status: "interrupted", text: "" });
  await restarted(60_000);
  await pause(20);
  assert.equal(desk.current(chat), null);
  assert.equal(sent.length, 0);
});
