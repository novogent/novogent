import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, test } from "node:test";

import { session, user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { eq } from "drizzle-orm";

import type { Moment } from "../live/watch";
import type { Ask } from "../schemas/chat";
import type { NoteFact, PresenceInput } from "../schemas/notifications";
import { MAX_DEVICES, Notifier, NotificationsError, pushAddressAllowed } from "./notifier";
import { TAB_TTL_MS } from "./presence";
import { startPushService, testBrowser } from "./testing";

// The server's notifications on a fresh database per test: devices and choices are stored, the
// watcher is a stand-in the test tells moments through, and pushes go to a recorder (or, in the
// last test, through the real Web Push transport to a push service on this machine).

/** A tab's message without its number; the setup numbers each in the order the test sends it. */
type Unnumbered = PresenceInput extends infer Input
  ? Input extends unknown
    ? Omit<Input, "seq">
    : never
  : never;

interface Sent {
  device: string;
  payload: Record<string, unknown>;
  ttl: number;
  urgency: string;
}

const stores: TestDatabase[] = [];
const notifiers: Notifier[] = [];
afterEach(() => {
  for (const notifier of notifiers.splice(0)) notifier.stop();
  for (const store of stores.splice(0)) store.close();
});

function setup(options: { realPush?: boolean } = {}) {
  const store = createTestDatabase();
  stores.push(store);
  const clock = { now: Date.UTC(2026, 10, 29, 12, 0) };
  const sent: Sent[] = [];
  const watching = { started: 0, stopped: 0, tell: null as ((moment: Moment) => void) | null };
  let status = 201;
  let seq = 0;
  const notifier = new Notifier({
    db: store.db,
    hermes: () => Promise.reject(new Error("The watcher is a stand-in here")),
    compose: (fact, language, { hideContent }) => ({
      title: fact.botName,
      body: `${fact.kind}${hideContent ? " hidden" : ""} (${language})`,
    }),
    subject: "https://novogent.test",
    allowLoopback: options.realPush ?? false,
    now: () => clock.now,
    ...(options.realPush
      ? {}
      : {
          deliver: async (device, payload, push) => {
            sent.push({ device: device.id, payload: JSON.parse(payload), ...push });
            return { status, gone: status === 404 || status === 410 };
          },
        }),
    watch: async (tell) => {
      watching.started += 1;
      watching.tell = tell;
      return {
        stop() {
          watching.stopped += 1;
        },
      };
    },
  });
  notifiers.push(notifier);

  async function person(name: string): Promise<string> {
    const id = `user-${randomBytes(6).toString("hex")}`;
    await store.db.insert(user).values({ id, name, email: `${id}@example.test` });
    return id;
  }

  /** A sign-in of `userId`, as better-auth stores it; returns its id. */
  async function signIn(userId: string): Promise<string> {
    const id = `session-${randomBytes(6).toString("hex")}`;
    await store.db.insert(session).values({
      id,
      token: randomBytes(16).toString("hex"),
      userId,
      expiresAt: new Date(clock.now + 7 * 24 * 60 * 60 * 1000),
      updatedAt: new Date(clock.now),
    });
    return id;
  }

  async function device(userId: string, endpoint?: string): Promise<string> {
    clock.now += 1;
    const browser = testBrowser();
    return notifier.register(userId, await signIn(userId), {
      subscription: browser.subscription(
        endpoint ?? `https://fcm.googleapis.com/fcm/send/${randomBytes(8).toString("hex")}`,
      ),
      language: "en",
      label: "Chrome · Android",
    });
  }

  return {
    store,
    notifier,
    sent,
    watching,
    clock,
    person,
    signIn,
    device,
    answer(next: number) {
      status = next;
    },
    async hear(moment: Moment) {
      await notifier.hear(moment);
      await notifier.idle();
    },
    async tab(userId: string, message: Unnumbered) {
      seq += 1;
      notifier.presenceReport(userId, { ...message, seq });
      await notifier.idle();
    },
    /** A message numbered by the test, to send messages out of order. */
    async numbered(userId: string, message: PresenceInput) {
      notifier.presenceReport(userId, message);
      await notifier.idle();
    },
    to: () => sent.map((each) => each.device),
    clear: () => sent.splice(0),
  };
}

const reply = (botId = "ada"): Moment => ({
  kind: "note",
  fact: { kind: "reply", botId, botName: botId.toUpperCase(), text: "Done" },
});
const approval: Ask = {
  kind: "approval",
  id: "a1",
  choices: ["once"],
  target: "command",
  command: "ls",
};
const ask = (key = "ada\na1"): Moment => ({
  kind: "ask",
  key,
  fact: { kind: "ask", botId: "ada", botName: "ADA", ask: approval },
});

test("Hermes is watched only while some device is on", async () => {
  const s = setup();
  await s.notifier.start();
  assert.equal(s.watching.started, 0, "nobody has signed up");
  const me = await s.person("Me");
  const phone = await s.device(me);
  await s.notifier.start();
  assert.equal(s.watching.started, 1);
  await s.notifier.setDevice(me, phone, { enabled: false });
  await s.notifier.start();
  assert.equal(s.watching.stopped, 1, "the only device was turned off");
});

test("only a push address a browser could have made is taken", async () => {
  assert.ok(pushAddressAllowed("https://fcm.googleapis.com/fcm/send/x", false));
  assert.ok(pushAddressAllowed("https://web.push.apple.com/abc", false));
  for (const address of [
    "http://fcm.googleapis.com/x",
    "https://10.0.0.5/push",
    "https://[::1]/push",
    "https://printer.local/push",
    "https://intranet/push",
    "https://user:secret@push.example.com/x",
    "http://127.0.0.1:9000/push",
  ]) {
    assert.ok(!pushAddressAllowed(address, false), address);
  }
  assert.ok(
    pushAddressAllowed("http://127.0.0.1:9000/push", true),
    "a local push service in development",
  );

  const s = setup();
  const me = await s.person("Me");
  const browser = testBrowser();
  const bad = { ...browser.subscription("https://fcm.googleapis.com/fcm/send/x") };
  bad.keys = { ...bad.keys, p256dh: Buffer.alloc(65, 1).toString("base64url") };
  await assert.rejects(
    s.notifier.register(me, await s.signIn(me), { subscription: bad, language: "en", label: "x" }),
    (error) => error instanceof NotificationsError && error.code === "BAD_SUBSCRIPTION",
  );
});

test("a browser that signs up again keeps its device; a renewed subscription replaces the old one", async () => {
  const s = setup();
  const me = await s.person("Me");
  const endpoint = "https://fcm.googleapis.com/fcm/send/same";
  const first = await s.device(me, endpoint);
  await s.notifier.setDevice(me, first, { enabled: false });
  const again = await s.device(me, endpoint);
  assert.equal(again, first);
  const overview = await s.notifier.overview(me, again);
  assert.deepEqual(
    overview.device,
    { known: true, enabled: false },
    "still off, as the person left it",
  );
  const renewed = await s.notifier.register(me, await s.signIn(me), {
    subscription: testBrowser().subscription("https://fcm.googleapis.com/fcm/send/renewed"),
    previous: endpoint,
    language: "tr",
    label: "Chrome · Android",
  });
  const after = await s.notifier.overview(me, renewed);
  assert.deepEqual(
    after.devices.map((device) => device.id),
    [renewed],
  );
});

test(`a person has at most ${MAX_DEVICES} devices; the next one makes room by dropping the oldest`, async () => {
  const s = setup();
  const me = await s.person("Me");
  const ids: string[] = [];
  for (let index = 0; index <= MAX_DEVICES; index += 1) ids.push(await s.device(me));
  const { devices } = await s.notifier.overview(me);
  assert.equal(devices.length, MAX_DEVICES);
  assert.ok(!devices.some((device) => device.id === ids[0]), "the first one went");
  assert.ok(devices.some((device) => device.id === ids.at(-1)));
});

test("nowhere in the app: every device hears; using one device: only that one", async () => {
  const s = setup();
  const me = await s.person("Me");
  const phone = await s.device(me);
  const laptop = await s.device(me);
  await s.hear(reply());
  assert.deepEqual(s.to().sort(), [laptop, phone].sort());
  s.clear();
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: true, here: true });
  await s.hear(reply());
  assert.deepEqual(s.to(), [laptop]);
});

test("nobody hears about the chat the person is looking at, nor where notifications are off", async () => {
  const s = setup();
  const me = await s.person("Me");
  const laptop = await s.device(me);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: true, here: true, viewing: "ada" });
  await s.hear(reply("ada"));
  assert.deepEqual(s.to(), []);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: false, here: true, viewing: "ada" });
  await s.hear(reply("ada"));
  assert.deepEqual(s.to(), [], "open in front and untouched, as while watching a long reply");
  await s.hear(reply("bora"));
  assert.deepEqual(s.to(), [laptop], "another Bot's chat is news");
  s.clear();
  await s.tab(me, { tab: "tab-laptop", active: true, here: true });
  await s.hear(reply("bora"));
  assert.deepEqual(s.to(), [], "using a browser that has them off: it is seen there");
});

test("a budget's note reaches the person even in that Bot's chat, which does not show it", async () => {
  const s = setup();
  const me = await s.person("Me");
  const laptop = await s.device(me);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: true, here: true, viewing: "ada" });
  await s.hear({
    kind: "note",
    fact: {
      kind: "budget",
      botId: "ada",
      botName: "Ada",
      team: "",
      teamName: "",
      event: "stopped",
      spentCents: 120,
      limitCents: 100,
    },
  });
  assert.deepEqual(s.to(), [laptop]);
});

test("at a device but not in the app: that device now, the others once the person leaves", async () => {
  const s = setup();
  const me = await s.person("Me");
  const phone = await s.device(me);
  const laptop = await s.device(me);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: false, here: true });
  await s.hear(reply());
  assert.deepEqual(s.to(), [laptop]);
  s.clear();
  await s.tab(me, { tab: "tab-laptop", gone: true });
  assert.deepEqual(s.to(), [phone], "the newest note, once, to the devices that missed it");
  s.clear();
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: false, here: true });
  await s.tab(me, { tab: "tab-laptop", gone: true });
  assert.deepEqual(s.to(), [], "never twice");
});

test("back in the app before leaving, what came meanwhile is seen there and not sent on", async () => {
  const s = setup();
  const me = await s.person("Me");
  await s.device(me);
  const laptop = await s.device(me);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: false, here: true });
  await s.hear(reply());
  s.clear();
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: true, here: true });
  await s.tab(me, { tab: "tab-laptop", gone: true });
  assert.deepEqual(s.to(), []);
});

test("a report that arrives after its tab's goodbye is dropped, so a closed tab never hides a note", async () => {
  const s = setup();
  const me = await s.person("Me");
  const laptop = await s.device(me);
  const tab = "tab-laptop";
  await s.numbered(me, { tab, seq: 1, device: laptop, active: true, here: true });
  await s.numbered(me, { tab, seq: 3, gone: true });
  await s.numbered(me, { tab, seq: 2, device: laptop, active: true, here: true, viewing: "ada" });
  await s.hear(reply("ada"));
  assert.deepEqual(s.to(), [laptop], "the chat is no longer in front");
  s.clear();
  await s.numbered(me, { tab, seq: 4, device: laptop, active: true, here: true, viewing: "ada" });
  await s.hear(reply("ada"));
  assert.deepEqual(s.to(), [], "back from the back-forward cache, the tab counts again");
  await s.numbered(me, { tab, seq: 2, device: laptop, active: false, here: true });
  await s.hear(reply("ada"));
  assert.deepEqual(s.to(), [], "an older report does not replace a newer one");
});

test("a note hidden by a chat on screen is told once that tab goes quiet without a goodbye", async () => {
  const s = setup();
  const me = await s.person("Me");
  const phone = await s.device(me);
  const laptop = await s.device(me);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: true, here: true, viewing: "ada" });
  await s.hear(reply("ada"));
  assert.deepEqual(s.to(), []);
  s.clock.now += TAB_TTL_MS - 1_000;
  await s.notifier.settle();
  assert.deepEqual(s.to(), [], "the tab may still be there");
  s.clock.now += 2_000;
  await s.notifier.settle();
  assert.deepEqual(s.to().sort(), [laptop, phone].sort());
  await s.notifier.settle();
  assert.equal(s.sent.length, 2, "once");
});

test("a note hidden by a chat on screen is dropped once that tab is heard from: it was seen", async () => {
  const s = setup();
  const me = await s.person("Me");
  const laptop = await s.device(me);
  await s.device(me);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: true, here: true, viewing: "ada" });
  await s.hear(reply("ada"));
  s.clock.now += 1_000;
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: false, here: true });
  s.clock.now += TAB_TTL_MS + 1_000;
  await s.notifier.settle();
  assert.deepEqual(s.to(), []);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: true, here: true, viewing: "ada" });
  await s.hear(reply("ada"));
  s.clock.now += 1_000;
  await s.tab(me, { tab: "tab-laptop", gone: true });
  s.clock.now += TAB_TTL_MS + 1_000;
  await s.notifier.settle();
  assert.deepEqual(s.to(), [], "a goodbye after the note says the tab was open when it came");
});

test("a tab that goes quiet counts as gone, as when the computer sleeps", async () => {
  const s = setup();
  const me = await s.person("Me");
  const phone = await s.device(me);
  const laptop = await s.device(me);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: false, here: true });
  await s.hear(reply());
  s.clear();
  s.clock.now += TAB_TTL_MS + 1_000;
  await s.notifier.settle();
  assert.deepEqual(s.to(), [phone]);
});

test("a question waits while its chat is in front, goes where the person is once they look away, and everywhere once they leave", async () => {
  const s = setup();
  const me = await s.person("Me");
  const phone = await s.device(me);
  const laptop = await s.device(me);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: true, here: true, viewing: "ada" });
  await s.hear(ask());
  assert.deepEqual(s.to(), [], "held while the chat is in front");
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: false, here: true });
  assert.deepEqual(s.to(), [laptop]);
  await s.tab(me, { tab: "tab-laptop", gone: true });
  assert.deepEqual(s.to(), [laptop, phone]);
  await s.notifier.settle();
  assert.equal(s.sent.length, 2, "each device once");
});

test("a question answered is never sent on", async () => {
  const s = setup();
  const me = await s.person("Me");
  const laptop = await s.device(me);
  await s.device(me);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: true, here: true, viewing: "ada" });
  await s.hear(ask());
  await s.hear({ kind: "answered", key: "ada\na1" });
  await s.tab(me, { tab: "tab-laptop", gone: true });
  assert.deepEqual(s.to(), []);
});

test("a note opens its own place: a reply at its stored row, a takeover at its request", async () => {
  const s = setup();
  const me = await s.person("Me");
  await s.device(me);
  await s.hear({
    kind: "note",
    fact: { kind: "reply", botId: "ada", botName: "ADA", text: "Done", rowId: 42 },
  });
  await s.hear({
    kind: "ask",
    key: "takeover-d1",
    fact: { kind: "takeover", botId: "ada", botName: "ADA", decisionId: "d1", step: "Sign in" },
  });
  const [reply, takeover] = s.sent;
  assert.equal(reply?.payload.href, "/bots/ada?row=42");
  assert.equal(takeover?.payload.href, "/company/decisions/d1");
});

test("every push wakes a phone; a question keeps for an hour, a reply for a day", async () => {
  const s = setup();
  const me = await s.person("Me");
  await s.device(me);
  await s.hear(ask());
  await s.hear(reply());
  const routine: NoteFact = {
    kind: "routine",
    botId: "ada",
    botName: "ADA",
    routineId: "r1",
    routine: "Brief",
    text: "x",
  };
  await s.hear({ kind: "note", fact: routine });
  const [question, note, found] = s.sent;
  assert.equal(question?.ttl, 3600);
  assert.equal(question?.urgency, "high");
  assert.equal(question?.payload.ask, true);
  assert.equal(note?.ttl, 86_400);
  assert.equal(note?.payload.href, "/bots/ada");
  assert.equal(note?.payload.tag, "novogent-bot-ada");
  assert.equal(note?.payload.title, "ADA");
  assert.equal(found?.payload.href, "/bots/ada/routines/r1");
});

test("a device its push service calls gone, or that refuses the key, is forgotten; a busy one is kept", async () => {
  const s = setup();
  const me = await s.person("Me");
  const phone = await s.device(me);
  s.answer(429);
  await s.hear(reply());
  assert.equal((await s.notifier.overview(me)).devices.length, 1);
  s.answer(410);
  await s.hear(reply());
  assert.equal((await s.notifier.overview(me)).devices.length, 0);
  await s.device(me);
  s.answer(403);
  await s.hear(reply());
  assert.equal((await s.notifier.overview(me)).devices.length, 0);
  assert.ok(phone);
});

test("each person chooses for themselves: a Bot turned off, hidden text, quiet hours", async () => {
  const s = setup();
  const me = await s.person("Me");
  const other = await s.person("Other");
  const mine = await s.device(me);
  const theirs = await s.device(other);
  await s.notifier.setBot(me, "ada", "off");
  await s.hear(reply("ada"));
  assert.deepEqual(s.to(), [theirs]);
  s.clear();
  await s.notifier.update(me, {
    hideContent: true,
    quietHours: { start: 11 * 60, end: 13 * 60, timeZone: "UTC" },
  });
  await s.hear(reply("bora"));
  const sent = s.sent.find((each) => each.device === mine);
  assert.equal(sent?.payload.body, "reply hidden (en)");
  assert.equal(sent?.payload.silent, true, "noon is inside 11:00 to 13:00");
  assert.equal(s.sent.find((each) => each.device === theirs)?.payload.silent, undefined);
  const overview = await s.notifier.overview(me, mine);
  assert.deepEqual(overview.bots, { default: "all", bots: { ada: "off" } });
  assert.deepEqual(overview.quietHours, { start: 660, end: 780, timeZone: "UTC" });
  assert.equal(overview.hideContent, true);
});

test("a person who turns other Bots off hears only the Bots they chose, a later Bot included", async () => {
  const s = setup();
  const me = await s.person("Me");
  const phone = await s.device(me);
  await s.notifier.setBotDefault(me, "off");
  await s.notifier.setBot(me, "ada", "all");
  await s.hear(reply("bora"));
  await s.hear(reply("cleo"));
  assert.deepEqual(s.to(), [], "bora and a Bot made later follow the person's level for others");
  await s.hear(reply("ada"));
  assert.deepEqual(s.to(), [phone]);
  assert.deepEqual((await s.notifier.overview(me)).bots, { default: "off", bots: { ada: "all" } });
});

test("a device with its own Bot choices goes by them, starting from a copy of the person's", async () => {
  const s = setup();
  const me = await s.person("Me");
  const phone = await s.device(me);
  const laptop = await s.device(me);
  await s.notifier.setBot(me, "ada", "needs");
  await s.notifier.setDevice(me, phone, { ownBots: true });
  await s.notifier.setBotDefault(me, "off", phone);
  await s.notifier.setBot(me, "bora", "all", phone);
  await s.hear(reply("bora"));
  assert.deepEqual(s.to().sort(), [laptop, phone].sort());
  s.clear();
  await s.hear(reply("cleo"));
  assert.deepEqual(s.to(), [laptop], "the phone hears no other Bot");
  s.clear();
  await s.hear(ask());
  assert.deepEqual(s.to().sort(), [laptop, phone].sort(), "the copy kept ada at what needs them");
  const overview = await s.notifier.overview(me, phone);
  assert.deepEqual(overview.devices.find((each) => each.id === phone)?.bots, {
    default: "off",
    bots: { ada: "needs", bora: "all" },
  });
  assert.equal(overview.devices.find((each) => each.id === laptop)?.bots, null);

  s.clear();
  await s.notifier.setDevice(me, phone, { ownBots: false });
  await s.hear(reply("cleo"));
  assert.deepEqual(s.to().sort(), [laptop, phone].sort(), "back to the person's choices");
  const stranger = await s.person("Stranger");
  await assert.rejects(s.notifier.setBot(stranger, "ada", "off", phone), NotificationsError);
});

test("a Bot set to what needs the person tells only its questions, and a muted routine keeps quiet", async () => {
  const s = setup();
  const me = await s.person("Me");
  const phone = await s.device(me);
  await s.notifier.setBot(me, "ada", "needs");
  await s.hear(reply("ada"));
  assert.deepEqual(s.to(), []);
  await s.hear(ask());
  assert.deepEqual(s.to(), [phone]);
  s.clear();
  const found = (routineId: string): Moment => ({
    kind: "note",
    fact: {
      kind: "routine",
      botId: "bora",
      botName: "BORA",
      routineId,
      routine: "Brief",
      text: "x",
    },
  });
  await s.notifier.setRoutine(me, "bora", "r1", true);
  await s.hear(found("r1"));
  assert.deepEqual(s.to(), []);
  await s.hear(found("r2"));
  assert.deepEqual(s.to(), [phone]);
  s.clear();
  // A routine that delivers to the Bot Chat: its result is the Bot's reply there.
  await s.hear({
    kind: "note",
    fact: { kind: "reply", botId: "bora", botName: "BORA", text: "Brief", routineId: "r1" },
  });
  assert.deepEqual(s.to(), []);
  assert.deepEqual((await s.notifier.overview(me)).mutedRoutines, [
    { botId: "bora", routineId: "r1" },
  ]);
  await s.notifier.setRoutine(me, "bora", "r1", false);
  assert.deepEqual((await s.notifier.overview(me)).mutedRoutines, []);
});

test("the push key pair is made once and kept", async () => {
  const s = setup();
  const me = await s.person("Me");
  const first = (await s.notifier.overview(me)).publicKey;
  const second = new Notifier({
    db: s.store.db,
    hermes: () => Promise.reject(new Error("unused")),
    compose: () => null,
    subject: "https://novogent.test",
  });
  notifiers.push(second);
  assert.equal((await second.overview(me)).publicKey, first);
});

test("a note travels encrypted through the real Web Push transport to a push service on this machine", async () => {
  const service = await startPushService();
  try {
    const s = setup({ realPush: true });
    const me = await s.person("Me");
    const browser = testBrowser();
    await s.notifier.register(me, await s.signIn(me), {
      subscription: browser.subscription(`${service.url}/push/me`),
      language: "tr",
      label: "Firefox · Linux",
    });
    await s.hear(reply());
    const push = service.received.at(-1);
    assert.ok(push, "the push service received it");
    assert.equal(push.headers.ttl, "86400");
    assert.equal(push.headers.urgency, "high");
    const payload = JSON.parse(browser.read(push.body));
    assert.equal(payload.title, "ADA");
    assert.equal(payload.body, "reply (tr)");
  } finally {
    await service.close();
  }
});

test("a person changes only their own devices", async () => {
  const s = setup();
  const me = await s.person("Me");
  const other = await s.person("Other");
  const theirs = await s.device(other);
  await assert.rejects(
    s.notifier.setDevice(me, theirs, { enabled: false }),
    (error) => error instanceof NotificationsError && error.code === "NOT_FOUND",
  );
  await s.notifier.remove(me, theirs);
  assert.deepEqual(
    (await s.notifier.overview(other)).devices.map((device) => device.enabled),
    [true],
  );
  assert.deepEqual((await s.notifier.overview(me, theirs)).device, {
    known: false,
    enabled: false,
  });
});

test("a request for the owner is told to the owner only", async () => {
  const s = setup();
  const owner = await s.person("Owner");
  await s.store.db.update(user).set({ superadmin: true }).where(eq(user.id, owner));
  const member = await s.person("Member");
  const ownersPhone = await s.device(owner);
  await s.device(member);
  const fact: Extract<NoteFact, { kind: "decision" }> = {
    kind: "decision",
    botId: "ada",
    botName: "Ada",
    decisionId: "d1",
    title: "Install the Invoice skill for Member",
    recommendation: "Install",
    actions: [{ id: "1", label: "Install" }],
  };
  await s.hear({ kind: "ask", key: "decision:d1", fact: { ...fact, forOwner: true } });
  assert.deepEqual(s.to(), [ownersPhone]);
  await s.hear({ kind: "ask", key: "decision:d2", fact: { ...fact, decisionId: "d2" } });
  assert.equal(s.sent.length, 3, "any other decision reaches both");
});
