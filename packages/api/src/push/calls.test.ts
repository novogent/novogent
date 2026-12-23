import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, test } from "node:test";

import { userAppearance } from "@novogent/db/schema/appearance";
import { session, user } from "@novogent/db/schema/auth";
import { botBinding, hermesInstallation } from "@novogent/db/schema/installations";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";

import { testConversation, testGrant } from "../access/access.fixtures";
import type { Moment } from "../live/watch";
import type { CallChoices, CallPersonInput } from "../schemas/calls";
import { RING_MS, type CallEvent } from "./calls";
import { Notifier } from "./notifier";
import { testBrowser } from "./testing";

// Calls through the notifier on a fresh database per test, with a clock the test moves. Pushes go
// to a recorder and the watcher is a stand-in, as in notifier.test.ts.

const MINUTE = 60_000;
const ada = `b~${"a".repeat(32)}`;
const bora = `b~${"b".repeat(32)}`;
const stores: TestDatabase[] = [];
const notifiers: Notifier[] = [];
afterEach(() => {
  for (const notifier of notifiers.splice(0)) notifier.stop();
  for (const store of stores.splice(0)) store.close();
});

async function setup() {
  const store = createTestDatabase();
  stores.push(store);
  const { db } = store;
  const clock = { now: Date.UTC(2026, 10, 29, 12, 0) };
  const timers = new Set<{ at: number; run: () => void }>();
  const pushed: string[] = [];
  const make = () => {
    const made = new Notifier({
      db,
      hermes: () => Promise.reject(new Error("The watcher is a stand-in here")),
      compose: (fact) => ({
        title: fact.botName,
        body: fact.kind === "call" ? `${fact.rang ? "called" : "held"}: ${fact.text}` : fact.kind,
      }),
      subject: "https://novogent.test",
      allowLoopback: false,
      now: () => clock.now,
      later: (run, ms) => {
        const timer = { at: clock.now + ms, run };
        timers.add(timer);
        return () => timers.delete(timer);
      },
      deliver: async (_device, payload) => {
        pushed.push(String((JSON.parse(payload) as { body: unknown }).body));
        return { status: 201, gone: false };
      },
      watch: async () => ({ stop: () => undefined }),
    });
    notifiers.push(made);
    return made;
  };
  const notifier = make();
  await db
    .insert(hermesInstallation)
    .values({ id: "local", identity: "a".repeat(32), primary: true });
  await db.insert(botBinding).values(
    [ada, bora].map((botId, index) => ({
      id: botId,
      botId,
      installationId: "local",
      profile: index === 0 ? "ada" : "bora",
      main: false,
      proof: `1:1:${index}`,
    })),
  );

  let people = 0;
  async function person(grant = true): Promise<string> {
    const id = `user-${randomBytes(6).toString("hex")}`;
    await db.insert(user).values({ id, name: "Person", email: `${id}@example.test` });
    const chat = people === 0 ? undefined : `chat-${people}`;
    people += 1;
    if (grant)
      for (const botId of [ada, bora]) {
        await testGrant(db, id, botId, "message", "assign");
        await testConversation(db, id, botId, chat, true);
      }
    return id;
  }

  /** One open app of the person: every call event it heard. */
  function app(userId: string, on = notifier) {
    const heard: CallEvent[] = [];
    on.calls.subscribe(userId, (event) => heard.push(event));
    return {
      heard,
      ringing: () => {
        const last = heard.findLast((event) => event.type === "call");
        return last?.type === "call" ? last.call : null;
      },
      rings: () => heard.filter((event) => event.type === "call" && event.call !== null).length,
      notes: () => heard.flatMap((event) => (event.type === "callNote" ? [event.note] : [])),
    };
  }

  /** A missed call queues its note, and the note queues its push. */
  const settled = async () => {
    for (let step = 0; step < 3; step += 1) await notifier.idle();
  };

  return {
    db,
    clock,
    notifier,
    pushed,
    make,
    person,
    app,
    calls: (userId: string, calls: Partial<CallChoices>) => notifier.update(userId, { calls }),
    async advance(ms: number) {
      clock.now += ms;
      for (const timer of timers) if (timer.at <= clock.now && timers.delete(timer)) timer.run();
      await settled();
    },
    async hear(moment: Moment) {
      await notifier.hear(moment);
      await notifier.idle();
    },
    async place(userId: string, input: CallPersonInput, unprompted = false, botId = ada) {
      const who = { userId, botId, botName: "Ada", unprompted };
      const result = await notifier.calls.place(who, input);
      await settled();
      return result;
    },
    async settle(userId: string, id: string, as: "answer" | "decline" | "declineAndStop") {
      const call = await notifier.calls.settle(userId, { id, as });
      await settled();
      return call;
    },
    async signIn(userId: string) {
      const id = `session-${randomBytes(6).toString("hex")}`;
      await db.insert(session).values({
        id,
        token: randomBytes(16).toString("hex"),
        userId,
        expiresAt: new Date(clock.now + 7 * 24 * 60 * MINUTE),
        updatedAt: new Date(clock.now),
      });
      return id;
    },
  };
}
type Setup = Awaited<ReturnType<typeof setup>>;

const question = (key = "q1"): Moment => ({
  kind: "ask",
  key,
  fact: {
    kind: "ask",
    botId: ada,
    botName: "Ada",
    ask: { kind: "approval", id: key, choices: ["once"], target: "command", command: "ls" },
  },
});
const failed = (id: string, botId = ada): Moment => ({
  kind: "note",
  eventId: id,
  fact: { kind: "replyFailed", botId, botName: "Ada", reason: "" },
});
const asked = (matter = "report"): CallPersonInput => ({
  because: "asked",
  matter,
  reason: "The report is done.",
});
const own = (matter = "invoice"): CallPersonInput => ({
  because: "own_judgment",
  matter,
  reason: "The invoice is due at five.",
  if_waits: "The order is cancelled tonight.",
});
/** Bots may call, and ada also on its own judgment. */
async function lettingAda(s: Setup, extra: Partial<CallChoices> = {}) {
  const me = await s.person();
  await s.calls(me, { on: true, own: true, ...extra });
  await s.notifier.calls.setBot(me, ada, { own: true });
  return me;
}

test("with the defaults nothing rings; the master switch alone turns on what was asked for and what waits", async () => {
  const s = await setup();
  const me = await s.person();
  const app = s.app(me);
  await s.hear(question());
  await s.hear(failed("f1"));
  await s.advance(20 * MINUTE);
  assert.equal((await s.place(me, asked())).ringing, false);
  assert.equal((await s.place(me, own())).ringing, false);
  assert.equal(app.rings(), 0);

  await s.calls(me, { on: true });
  await s.hear(failed("f2"));
  assert.equal((await s.place(me, own("other"))).ringing, false, "own judgment stays off");
  assert.equal(app.rings(), 0);
  assert.equal((await s.place(me, asked("second"))).ringing, true);
  assert.equal(app.ringing()?.why.kind, "asked");
});

test("a question rings after the wait the person chose, once, and not when it was answered meanwhile", async () => {
  const s = await setup();
  const me = await s.person();
  await s.calls(me, { on: true });
  await s.advance(MINUTE);
  const app = s.app(me);
  await s.hear(question("q1"));
  await s.advance(4 * MINUTE);
  assert.equal(app.rings(), 0);
  await s.hear({ kind: "answered", key: "q1" });
  await s.advance(5 * MINUTE);
  assert.equal(app.rings(), 0, "settled before the wait ran out");

  await s.hear(question("q2"));
  await s.advance(5 * MINUTE);
  assert.equal(app.ringing()?.why.kind, "question");
  await s.hear({ kind: "answered", key: "q2" });
  assert.equal(app.ringing(), null, "the ring stops with the question");
  await s.hear(question("q2"));
  await s.advance(20 * MINUTE);
  assert.equal(app.rings(), 1, "one matter rings once");

  await s.calls(me, { waiting: false });
  await s.hear(question("q3"));
  await s.advance(20 * MINUTE);
  assert.equal(app.rings(), 1);
});

test("quiet hours, the gap and the chat on screen hold a call back", async () => {
  const s = await setup();
  const me = await s.person();
  await s.db.insert(userAppearance).values({ userId: me, timeZone: "UTC" });
  await s.calls(me, { on: true, stopped: true });
  const app = s.app(me);
  await s.notifier.update(me, { quietHours: { start: 11 * 60, end: 13 * 60 } });
  await s.hear(failed("quiet"));
  const quiet = await s.place(me, asked());
  assert.match(quiet.message, /quiet hours/);
  assert.equal(app.rings(), 0);
  await s.notifier.update(me, { quietHours: null });

  await s.hear(failed("first"));
  assert.equal(app.rings(), 1);
  await s.advance(RING_MS);
  await s.hear(failed("soon", bora));
  assert.equal(app.rings(), 1, "less than ten minutes after the last ring");
  await s.advance(10 * MINUTE);
  await s.hear(failed("later"));
  assert.equal(app.rings(), 2);
  await s.advance(20 * MINUTE);

  const signIn = await s.signIn(me);
  const tab = { tab: "tab-1", active: true, here: true };
  s.notifier.presenceReport(me, signIn, { ...tab, seq: 1, viewing: ada });
  await s.notifier.idle();
  await s.hear(failed("seen"));
  assert.equal(app.rings(), 2, "the conversation is in front of them");
  s.notifier.presenceReport(me, signIn, { ...tab, seq: 2, onCall: true });
  await s.notifier.idle();
  await s.hear(failed("talking"));
  assert.equal(app.rings(), 2, "they are in a call");
});

test("nobody is called about a Bot they may not message, and a switched off Bot does not call", async () => {
  const s = await setup();
  const stranger = await s.person(false);
  await s.calls(stranger, { on: true, stopped: true });
  const app = s.app(stranger);
  await s.hear(failed("f1"));
  assert.equal((await s.place(stranger, asked())).ringing, false);
  assert.deepEqual(app.heard, [{ type: "call", call: null }]);

  const me = await s.person();
  await s.calls(me, { on: true });
  const mine = s.app(me);
  await s.notifier.calls.setBot(me, ada, { may: false });
  assert.equal((await s.place(me, asked("a"))).ringing, false);
  await s.notifier.calls.setBot(me, ada, { may: true });
  await s.notifier.setBot(me, ada, "off");
  assert.equal((await s.place(me, asked("b"))).ringing, false);
  await s.notifier.setBot(me, ada, "needs");
  assert.equal((await s.place(me, asked("c"))).ringing, true);
  assert.equal(mine.rings(), 1);
});

test("of two devices that answer at once one gets the call, and the other stops ringing", async () => {
  const s = await setup();
  const me = await s.person();
  await s.calls(me, { on: true });
  const [phone, laptop] = [s.app(me), s.app(me)];
  await s.place(me, asked());
  const id = phone.ringing()?.id;
  assert.ok(id);
  assert.equal(laptop.ringing()?.id, id);
  const got = await Promise.all([s.settle(me, id, "answer"), s.settle(me, id, "answer")]);
  assert.equal(got.filter((call) => call !== null).length, 1);
  assert.equal(phone.ringing(), null);
  assert.equal(laptop.ringing(), null);
  await s.advance(RING_MS);
  assert.deepEqual(phone.notes(), [], "an answered call leaves no note");
});

test("a call is missed after 45 seconds; only one the Bot asked for leaves a note", async () => {
  const s = await setup();
  const me = await s.person();
  const signIn = await s.signIn(me);
  await s.notifier.register(me, signIn, {
    subscription: testBrowser().subscription("https://fcm.googleapis.com/fcm/send/calls"),
    language: "en",
    label: "Browser",
  });
  await s.calls(me, { on: true, stopped: true });
  const app = s.app(me);
  await s.place(me, asked());
  await s.advance(RING_MS - 1);
  assert.ok(app.ringing());
  await s.advance(1);
  assert.equal(app.ringing(), null);
  assert.deepEqual(
    app.notes().map(({ text, rang }) => ({ text, rang })),
    [{ text: "The report is done.", rang: true }],
  );
  assert.deepEqual(s.pushed, ["called: The report is done."]);

  await s.advance(10 * MINUTE);
  await s.hear(failed("f1"));
  const id = app.ringing()?.id;
  assert.ok(id);
  await s.settle(me, id, "decline");
  assert.equal(app.notes().length, 1);
  assert.deepEqual(s.pushed.slice(1), ["replyFailed"], "the failure's own note stands");
});

test("a restarted server rings no old call", async () => {
  const s = await setup();
  const me = await s.person();
  await s.calls(me, { on: true });
  await s.place(me, asked());
  s.notifier.stop();
  const next = s.make();
  assert.equal(s.app(me, next).ringing(), null);
  await next.start();
  await next.hear(question("old"));
  await next.idle();
  await s.advance(20 * MINUTE);
  assert.equal(s.app(me, next).ringing(), null, "nor one for a question that was open before");
});

test("work an outside event started cannot claim that the person asked", async () => {
  const s = await setup();
  const me = await s.person();
  await s.calls(me, { on: true });
  const app = s.app(me);
  const refused = await s.place(me, asked(), true);
  assert.equal(refused.ringing, false);
  assert.match(refused.message, /own_judgment/);
  assert.equal(app.rings(), 0);
});

test("a Bot calls on its own judgment only when chosen, and the same matter leaves one note", async () => {
  const s = await setup();
  const me = await s.person();
  await s.calls(me, { on: true, own: true });
  const app = s.app(me);
  assert.match((await s.place(me, own())).message, /not chosen/);
  assert.match((await s.place(me, own())).message, /already tried/);
  assert.equal(app.notes().length, 1);
  assert.deepEqual(app.notes()[0], {
    ...app.notes()[0],
    text: "The invoice is due at five.",
    ifWaits: "The order is cancelled tonight.",
    rang: false,
  });
  await s.notifier.calls.setBot(me, ada, { own: true });
  assert.equal((await s.place(me, own("another"))).ringing, true);
  await s.advance(RING_MS);
  assert.equal(app.notes().length, 2, "a missed one leaves one note");
});

test("a Bot rings twice a day on its own judgment, by the day of the person's clock, over a restart", async () => {
  const s = await setup();
  const me = await lettingAda(s);
  // 12:00 UTC is 21:00 in Tokyo, so the person's day ends in three hours.
  await s.db.insert(userAppearance).values({ userId: me, timeZone: "Asia/Tokyo" });
  assert.equal((await s.place(me, own("one"))).ringing, true);
  await s.advance(20 * MINUTE);
  assert.equal((await s.place(me, own("two"))).ringing, true);
  await s.advance(20 * MINUTE);
  assert.match((await s.place(me, own("three"))).message, /twice today/);
  const who = { userId: me, botId: ada, botName: "Ada", unprompted: false };
  const restarted = s.make();
  assert.match((await restarted.calls.place(who, own("four"))).message, /twice today/);
  await s.advance(3 * 60 * MINUTE);
  assert.equal((await s.place(me, own("five"))).ringing, true, "a new day in Tokyo");
});

test("own judgment rings in quiet hours only with the extra switch", async () => {
  const s = await setup();
  const me = await lettingAda(s);
  await s.db.insert(userAppearance).values({ userId: me, timeZone: "UTC" });
  await s.notifier.update(me, { quietHours: { start: 11 * 60, end: 13 * 60 } });
  assert.match((await s.place(me, own("one"))).message, /quiet hours/);
  await s.calls(me, { ownInQuietHours: true });
  assert.equal((await s.place(me, own("two"))).ringing, true);
  assert.match((await s.place(me, asked())).message, /quiet hours/);
});

test("'I didn't ask for this call' declines it, and the Bot rings as asked no more until allowed again", async () => {
  const s = await setup();
  const me = await lettingAda(s);
  const app = s.app(me);
  await s.place(me, asked("one"));
  const id = app.ringing()?.id;
  assert.ok(id);
  await s.advance(RING_MS);
  assert.equal(app.notes()[0]?.asked, true, "a missed one can be denied as well");
  await s.settle(me, id, "declineAndStop");
  const { calls } = await s.notifier.overview(me);
  assert.deepEqual(calls.notAskedBots, [ada]);
  assert.deepEqual(calls.ownBots, [ada], "its own judgment is a choice of its own");
  assert.match((await s.place(me, asked("two"))).message, /had not asked/);
  assert.equal(app.notes().at(-1)?.rang, false, "the reason comes as a note");
  assert.equal((await s.place(me, asked("two"), false, bora)).ringing, true, "other Bots may");
  await s.advance(20 * MINUTE);
  assert.equal((await s.place(me, own("three"))).ringing, true);
  await s.advance(20 * MINUTE);
  await s.notifier.calls.setBot(me, ada, { asked: true });
  assert.equal((await s.place(me, asked("four"))).ringing, true);
});

test("'Don't let this Bot call on its own' declines the call and takes the Bot off the list", async () => {
  const s = await setup();
  const me = await lettingAda(s);
  const app = s.app(me);
  await s.place(me, own("one"));
  const id = app.ringing()?.id;
  assert.ok(id);
  assert.equal(await s.settle(me, id, "declineAndStop"), null);
  assert.equal(app.ringing(), null);
  assert.equal(app.notes().length, 1);
  const { calls } = await s.notifier.overview(me);
  assert.deepEqual(calls.ownBots, []);
  assert.deepEqual(calls.offBots, [], "it may still call for the other reasons");
  await s.advance(20 * MINUTE);
  assert.match((await s.place(me, own("two"))).message, /not chosen/);
});
