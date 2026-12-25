import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, test } from "node:test";

import { openSharedIn } from "@novogent/auth/shared-conversations";
import { userAppearance } from "@novogent/db/schema/appearance";
import { session, user } from "@novogent/db/schema/auth";
import { botBinding, hermesInstallation } from "@novogent/db/schema/installations";
import { notificationProgress } from "@novogent/db/schema/notifications";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { eq } from "drizzle-orm";

import { testConversation, testGrant } from "../access/access.fixtures";
import type { Moment } from "../live/watch";
import type { Ask } from "../schemas/chat";
import type { NoteFact, PresenceInput } from "../schemas/notifications";
import { topicView } from "../schemas/topic-id";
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
const ada = `b~${"a".repeat(32)}`;
const bora = `b~${"b".repeat(32)}`;
const cleo = `b~${"c".repeat(32)}`;
const namesake = `b~${"d".repeat(32)}`;
afterEach(() => {
  for (const notifier of notifiers.splice(0)) notifier.stop();
  for (const store of stores.splice(0)) store.close();
});

/** `answers` holds back what a device's push service says until it resolves. */
function setup(options: { realPush?: boolean; answers?: (device: string) => Promise<void> } = {}) {
  const store = createTestDatabase();
  stores.push(store);
  const devices = new Map<string, string>();
  const tabs = new Map<string, string>();
  let bound = false;
  let people = 0;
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
            await options.answers?.(device.id);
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
    if (!bound) {
      await store.db.insert(hermesInstallation).values([
        { id: "local", identity: "a".repeat(32), primary: true },
        { id: "remote", identity: "b".repeat(32), primary: false },
      ]);
      const profiles = [
        [ada, "ada"],
        [bora, "bora"],
        [cleo, "cleo"],
        [namesake, "ada"],
      ] as const;
      await store.db.insert(botBinding).values(
        profiles.map(([botId, profile], index) => ({
          id: botId,
          botId,
          installationId: botId === namesake ? "remote" : "local",
          profile,
          main: false,
          proof: `1:1:${index}`,
        })),
      );
      bound = true;
    }
    const id = `user-${randomBytes(6).toString("hex")}`;
    await store.db.insert(user).values({ id, name, email: `${id}@example.test` });
    // The first person holds each Bot Chat; everyone after them has a chat of their own.
    const session = people === 0 ? undefined : `chat-${people}`;
    people += 1;
    for (const botId of [ada, bora, cleo, namesake]) {
      await testGrant(store.db, id, botId, "message", "assign");
      await testConversation(store.db, id, botId, session, true);
    }
    return id;
  }

  /** Sets the time zone a person chose, or the one their device reported. */
  async function reads(
    userId: string,
    zones: { timeZone?: string; deviceTimeZone?: string },
  ): Promise<void> {
    await store.db
      .insert(userAppearance)
      .values({ userId, ...zones })
      .onConflictDoUpdate({ target: userAppearance.userId, set: zones });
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

  async function device(userId: string, endpoint?: string, signInId?: string): Promise<string> {
    clock.now += 1;
    const browser = testBrowser();
    const sessionId = signInId ?? (await signIn(userId));
    const id = await notifier.register(userId, sessionId, {
      subscription: browser.subscription(
        endpoint ?? `https://fcm.googleapis.com/fcm/send/${randomBytes(8).toString("hex")}`,
      ),
      language: "en",
      label: "Chrome · Android",
    });
    devices.set(id, sessionId);
    return id;
  }

  function sessionFor(id: string) {
    const sessionId = devices.get(id);
    assert.ok(sessionId);
    return sessionId;
  }

  async function numbered(userId: string, message: PresenceInput) {
    const key = `${userId}/${message.tab}`;
    const sessionId =
      "device" in message && message.device
        ? sessionFor(message.device)
        : (tabs.get(key) ?? (await signIn(userId)));
    tabs.set(key, sessionId);
    notifier.presenceReport(userId, sessionId, message);
    await notifier.idle();
  }

  return {
    store,
    notifier,
    sent,
    watching,
    clock,
    person,
    signIn,
    sessionFor,
    device,
    reads,
    answer(next: number) {
      status = next;
    },
    async hear(moment: Moment) {
      await notifier.hear(moment);
      await notifier.idle();
    },
    async tab(userId: string, message: Unnumbered) {
      seq += 1;
      await numbered(userId, { ...message, seq });
    },
    /** A message numbered by the test, to send messages out of order. */
    numbered,
    to: () => sent.map((each) => each.device),
    clear: () => sent.splice(0),
  };
}

/** A reply in the first person's chat, or in the one `session` names. */
const reply = (botId = ada, session?: string): Moment => ({
  kind: "note",
  fact: {
    kind: "reply",
    botId,
    botName: botId === ada || botId === namesake ? "ADA" : "BORA",
    ...(session ? { session } : {}),
    text: "Done",
  },
});
const approval: Ask = {
  kind: "approval",
  id: "a1",
  choices: ["once"],
  target: "command",
  command: "ls",
};
const ask = (key = `${ada}\na1`): Moment => ({
  kind: "ask",
  key,
  fact: { kind: "ask", botId: ada, botName: "ADA", ask: approval },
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
  const current = s.sessionFor(first);
  const again = await s.device(me, endpoint, current);
  assert.equal(again, first);
  const overview = await s.notifier.overview(me, again, current);
  assert.deepEqual(
    overview.device,
    { known: true, enabled: false },
    "still off, as the person left it",
  );
  const renewed = await s.notifier.register(me, current, {
    subscription: testBrowser().subscription("https://fcm.googleapis.com/fcm/send/renewed"),
    previous: endpoint,
    language: "tr",
    label: "Chrome · Android",
  });
  const after = await s.notifier.overview(me, renewed, current);
  assert.deepEqual(after.device, { known: true, enabled: false });
  assert.deepEqual(
    after.devices.map((device) => device.id),
    [renewed],
  );
});

test("re-authentication rotates the registration, keeping only the same person's preferences", async () => {
  const s = setup();
  const me = await s.person("Me");
  const other = await s.person("Other");
  const endpoint = "https://push.example.com/device";
  const first = await s.device(me, endpoint);
  await s.notifier.setBot(me, ada, "off", first);
  await s.notifier.setDevice(me, first, { enabled: false });
  const sessionId = await s.signIn(me);
  assert.deepEqual((await s.notifier.overview(me, first, sessionId)).device, {
    known: false,
    enabled: false,
  });
  await assert.rejects(s.device(other, endpoint, sessionId), NotificationsError);
  const fresh = await s.device(me, endpoint, sessionId);
  assert.notEqual(fresh, first);
  assert.equal((await s.notifier.overview(me, fresh, s.sessionFor(first))).device.known, false);
  const mine = await s.notifier.overview(me, fresh, sessionId);
  assert.deepEqual(mine.device, { known: true, enabled: false });
  assert.equal(mine.devices[0]?.bots?.bots[ada], "off");
  const theirs = await s.device(other, endpoint);
  assert.notEqual(theirs, fresh);
  assert.deepEqual((await s.notifier.overview(me)).devices, []);
  assert.equal((await s.notifier.overview(other)).devices[0]?.bots, null);
  await s.hear(reply(ada, "chat-1"));
  assert.deepEqual(s.to(), [theirs]);
});

test("held notices never move to replacement devices and a revoked session cannot hide a reply", async () => {
  const s = setup();
  const me = await s.person("Me");
  const endpoint = "https://push.example.com/device";
  const phone = await s.device(me, endpoint);
  const laptop = await s.device(me);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: false, here: true });
  await s.hear(ask());
  await s.hear(reply());
  assert.deepEqual(s.to(), [laptop, laptop]);
  await s.notifier.remove(me, phone);
  const replacement = await s.device(me, endpoint);
  s.clear();
  await s.tab(me, { tab: "tab-laptop", gone: true });
  assert.deepEqual(s.to(), []);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: true, here: true, viewing: ada });
  await s.store.db.delete(session).where(eq(session.id, s.sessionFor(laptop)));
  await s.hear(reply());
  assert.deepEqual(s.to(), [replacement]);
  await s.store.db
    .update(session)
    .set({ expiresAt: new Date(s.clock.now) })
    .where(eq(session.id, s.sessionFor(replacement)));
  await s.hear(reply());
  assert.deepEqual(s.to(), [replacement]);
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

test("a reply reaches the person of its chat alone, and nobody once they lost the Bot", async () => {
  const s = setup();
  const mert = await s.person("Mert");
  const ece = await s.person("Ece");
  const phone = await s.device(mert);
  const colleague = await s.device(ece);
  await s.hear(reply());
  await s.hear(reply(ada, "chat-1"));
  assert.deepEqual(s.to(), [phone, colleague]);
  s.clear();
  await testGrant(s.store.db, mert, ada);
  await s.hear(reply());
  await s.hear(reply(ada, "chat-1"));
  assert.deepEqual(s.to(), [colleague]);
});

test("a topic's reply reaches whoever reads that topic and nobody else, and opens it", async () => {
  const s = setup();
  const mert = await s.person("Mert");
  const ece = await s.person("Ece");
  const deniz = await s.person("Deniz");
  const [phone, colleague] = [await s.device(mert), await s.device(ece)];
  const third = await s.device(deniz);
  let rowId = 6;
  const inTopic = (topic: string): Moment => {
    rowId += 1;
    return {
      kind: "note",
      fact: { kind: "reply", botId: ada, botName: "ADA", topic, text: "Done", rowId },
    };
  };
  await testConversation(s.store.db, mert, ada, "t-own", false);
  await s.hear(inTopic("t-own"));
  assert.deepEqual(s.to(), [phone]);
  assert.equal(s.sent[0]?.payload.href, `/bots/${ada}?topic=t-own&row=7`);
  s.clear();

  for (const userId of [mert, ece, deniz])
    await testGrant(s.store.db, userId, ada, "message", "share");
  await s.store.db.transaction((tx) =>
    openSharedIn(
      tx,
      { kind: "system", id: null },
      { id: "t-shared", kind: "topic", createdBy: mert, botIds: [ada], people: [ece] },
    ),
  );
  await s.hear(inTopic("t-shared"));
  assert.deepEqual(s.to().sort(), [phone, colleague].sort());
  s.clear();
  // Looking at the topic hides its note there; the Bot's own chat in front does not.
  await s.tab(mert, {
    tab: "tab-topic-1",
    device: phone,
    active: true,
    here: true,
    viewing: topicView(ada, "t-shared"),
  });
  await s.hear(inTopic("t-shared"));
  assert.deepEqual(s.to(), [colleague]);
  assert.ok(!s.to().includes(third));
});

test("a Bot's reply in a group reaches the people in it alone, and opens the group", async () => {
  const s = setup();
  const mert = await s.person("Mert");
  const ece = await s.person("Ece");
  const phone = await s.device(mert);
  await s.device(ece);
  for (const userId of [mert, ece])
    for (const botId of [ada, bora]) await testGrant(s.store.db, userId, botId, "message", "share");
  await s.store.db.transaction((tx) =>
    openSharedIn(
      tx,
      { kind: "system", id: null },
      { id: "g-1", kind: "group", createdBy: mert, botIds: [ada, bora], people: [] },
    ),
  );
  const moment: Moment = {
    kind: "note",
    eventId: "g-1/m2",
    fact: {
      kind: "groupReply",
      botId: ada,
      botName: "ADA",
      group: "Launch",
      room: { id: "g-1", botIds: [ada, bora], createdAt: 1 },
      text: "Done",
    },
  };
  await s.hear(moment);
  await s.hear(moment);
  assert.deepEqual(s.to(), [phone]);
  assert.equal(s.sent[0]?.payload.href, "/groups/g-1");
});

test("a step that waits in a group reaches once whoever takes part in it, and nobody else", async () => {
  const s = setup();
  const mert = await s.person("Mert");
  const ece = await s.person("Ece");
  const phone = await s.device(mert);
  await s.device(ece);
  for (const userId of [mert, ece])
    for (const botId of [ada, bora]) await testGrant(s.store.db, userId, botId, "message", "share");
  await s.store.db.transaction((tx) =>
    openSharedIn(
      tx,
      { kind: "system", id: null },
      { id: "g-1", kind: "group", createdBy: mert, botIds: [ada, bora], people: [] },
    ),
  );
  const moment: Moment = {
    kind: "ask",
    key: "g-1\na1",
    fact: {
      kind: "groupAsk",
      botId: ada,
      botName: "ADA",
      group: "Launch",
      room: { id: "g-1", botIds: [ada, bora], createdAt: 1 },
      ask: {
        kind: "approval",
        id: "a1",
        choices: ["once", "deny"],
        target: "command",
        command: "ls",
      },
    },
  };
  await s.hear(moment);
  await s.hear(moment);
  assert.deepEqual(s.to(), [phone]);
  assert.equal(s.sent[0]?.payload.href, "/groups/g-1");
  await s.hear({ kind: "answered", key: "g-1\na1" });
  await s.hear(moment);
  assert.deepEqual(s.to(), [phone], "the same approval is no news twice");
});

test("whoever a group's message names hears of it alone, at that message, and nobody outside the group", async () => {
  const s = setup();
  const mert = await s.person("Mert");
  const ece = await s.person("Ece");
  const phone = await s.device(mert);
  await s.device(ece);
  for (const botId of [ada, bora]) await testGrant(s.store.db, mert, botId, "share");
  await s.store.db.transaction((tx) =>
    openSharedIn(
      tx,
      { kind: "system", id: null },
      { id: "g-1", kind: "group", createdBy: mert, botIds: [ada, bora], people: [] },
    ),
  );
  const at = `user:${"a".repeat(64)}`;
  const naming = (forUser: string): Moment => ({
    kind: "note",
    eventId: `named:${forUser}:${at}`,
    fact: {
      kind: "named",
      botId: "",
      botName: "",
      forUser,
      who: "Deniz",
      group: "Launch",
      room: { id: "g-1", botIds: [ada, bora], createdAt: 1 },
      at,
      text: "Look",
    },
  });
  await s.hear(naming(mert));
  await s.hear(naming(ece));
  assert.deepEqual(s.to(), [phone]);
  assert.equal(s.sent[0]?.payload.href, `/groups/g-1?at=${encodeURIComponent(at)}`);
});

test("a test note goes to the person's own device wherever they are, and says when it was refused", async () => {
  const s = setup();
  const mert = await s.person("Mert");
  const ece = await s.person("Ece");
  const phone = await s.device(mert);
  await s.tab(mert, { tab: "tab-test-1", device: phone, active: true, here: true });
  assert.deepEqual(await s.notifier.test(mert, phone), { sent: true });
  assert.deepEqual(s.to(), [phone]);
  await assert.rejects(
    s.notifier.test(ece, phone),
    (error) => error instanceof NotificationsError && error.code === "NOT_FOUND",
  );
  s.answer(410);
  assert.deepEqual(await s.notifier.test(mert, phone), { sent: false });
});

test("nobody hears about the chat the person is looking at, nor where notifications are off", async () => {
  const s = setup();
  const me = await s.person("Me");
  const laptop = await s.device(me);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: true, here: true, viewing: ada });
  await s.hear(reply(ada));
  assert.deepEqual(s.to(), []);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: false, here: true, viewing: ada });
  await s.hear(reply(ada));
  assert.deepEqual(s.to(), [], "open in front and untouched, as while watching a long reply");
  await s.hear(reply(bora));
  assert.deepEqual(s.to(), [laptop], "another Bot's chat is news");
  s.clear();
  await s.tab(me, { tab: "tab-laptop", active: true, here: true });
  await s.hear(reply(bora));
  assert.deepEqual(s.to(), [], "using a browser that has them off: it is seen there");
});

test("a budget's note reaches the person even in that Bot's chat, which does not show it", async () => {
  const s = setup();
  const me = await s.person("Me");
  const laptop = await s.device(me);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: true, here: true, viewing: ada });
  await s.hear({
    kind: "note",
    fact: {
      kind: "budget",
      botId: ada,
      botName: "Ada",
      team: "",
      teamName: "",
      event: "stopped",
      spentCents: 120,
      limitCents: 100,
      plan: null,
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
  await s.numbered(me, { tab, seq: 2, device: laptop, active: true, here: true, viewing: ada });
  await s.hear(reply(ada));
  assert.deepEqual(s.to(), [laptop], "the chat is no longer in front");
  s.clear();
  await s.numbered(me, { tab, seq: 4, device: laptop, active: true, here: true, viewing: ada });
  await s.hear(reply(ada));
  assert.deepEqual(s.to(), [], "back from the back-forward cache, the tab counts again");
  await s.numbered(me, { tab, seq: 2, device: laptop, active: false, here: true });
  await s.hear(reply(ada));
  assert.deepEqual(s.to(), [], "an older report does not replace a newer one");
});

test("a push address that never answers holds up nobody else, and its own notes keep their order", async () => {
  let slow = "";
  const answered = Promise.withResolvers<void>();
  const s = setup({
    answers: async (device) => {
      if (device === slow) await answered.promise;
    },
  });
  const [me, other] = [await s.person("Me"), await s.person("Other")];
  slow = await s.device(me);
  const phone = await s.device(other);
  for (let count = 0; count < 12; count++)
    await s.notifier.hear({
      kind: "note",
      fact: {
        kind: "routine",
        botId: ada,
        botName: "ADA",
        routineId: `routine-${count}`,
        routine: "Prices",
        text: "Done",
      },
    });
  assert.equal(s.to().filter((device) => device === phone).length, 12);
  assert.equal(s.to().filter((device) => device === slow).length, 1);
  answered.resolve();
  await s.notifier.idle();
  const hrefs = s.sent
    .filter(({ device }) => device === slow)
    .map(({ payload }) => String(payload.href).split("-").at(-1));
  assert.deepEqual(hrefs, ["0", "4", "5", "6", "7", "8", "9", "10", "11"]);
});

test("a note that waited behind a slow push is not sent once its device is turned off", async () => {
  const answered = Promise.withResolvers<void>();
  const s = setup({ answers: () => answered.promise });
  const me = await s.person("Me");
  const phone = await s.device(me);
  await s.notifier.hear(reply(ada));
  await s.notifier.hear(reply(bora));
  await s.notifier.setDevice(me, phone, { enabled: false });
  answered.resolve();
  await s.notifier.idle();
  assert.equal(s.sent.length, 1);
});

test("a reminder kept for the person's other devices goes nowhere once the decision is answered", async () => {
  const s = setup();
  const me = await s.person("Me");
  await s.device(me);
  const laptop = await s.device(me);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: false, here: true });
  await s.hear({
    kind: "note",
    eventId: "decision-reminder:d1",
    fact: {
      kind: "decision",
      botId: ada,
      botName: "ADA",
      decisionId: "d1",
      title: "Renew?",
      recommendation: null,
      actions: [],
      reminder: { silence: null },
    },
  });
  assert.deepEqual(s.to(), [laptop]);
  await s.hear({ kind: "answered", key: "decision:d1" });
  await s.tab(me, { tab: "tab-laptop", gone: true });
  await s.notifier.settle();
  await s.notifier.idle();
  assert.deepEqual(s.to(), [laptop]);
});

test("a note hidden by a chat on screen is told once that tab goes quiet without a goodbye", async () => {
  const s = setup();
  const me = await s.person("Me");
  const phone = await s.device(me);
  const laptop = await s.device(me);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: true, here: true, viewing: ada });
  await s.hear(reply(ada));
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
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: true, here: true, viewing: ada });
  await s.hear(reply(ada));
  s.clock.now += 1_000;
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: false, here: true });
  s.clock.now += TAB_TTL_MS + 1_000;
  await s.notifier.settle();
  assert.deepEqual(s.to(), []);
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: true, here: true, viewing: ada });
  await s.hear(reply(ada));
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
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: true, here: true, viewing: ada });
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
  await s.tab(me, { tab: "tab-laptop", device: laptop, active: true, here: true, viewing: ada });
  await s.hear(ask());
  await s.hear({ kind: "answered", key: `${ada}\na1` });
  await s.tab(me, { tab: "tab-laptop", gone: true });
  assert.deepEqual(s.to(), []);
});

test("a note opens its own place: a reply at its stored row, a takeover at its request", async () => {
  const s = setup();
  const me = await s.person("Me");
  await s.device(me);
  await s.hear({
    kind: "note",
    fact: { kind: "reply", botId: ada, botName: "ADA", text: "Done", rowId: 42 },
  });
  await s.hear({
    kind: "ask",
    key: "takeover-d1",
    fact: { kind: "takeover", botId: ada, botName: "ADA", decisionId: "d1", step: "Sign in" },
  });
  const [reply, takeover] = s.sent;
  assert.equal(reply?.payload.href, `/bots/${ada}?row=42`);
  assert.equal(takeover?.payload.href, "/company/decisions/d1");
  assert.equal(takeover?.payload.bot, ada, "its address names no Bot, so the note does");
});

test("an open Bot Chat hides only its own reply, even after a namesake replays the same row", async () => {
  const s = setup();
  const me = await s.person("Me");
  const phone = await s.device(me);
  await s.tab(me, { tab: "tab-phone", active: true, here: true, device: phone, viewing: ada });
  const row = (botId: string): Moment => ({
    kind: "note",
    fact: { kind: "reply", botId, botName: "Ada", text: "Done", rowId: 42 },
  });
  const takeover: Moment = {
    kind: "ask",
    key: "decision:d1",
    fact: { kind: "takeover", botId: ada, botName: "Ada", decisionId: "d1", step: "Sign in" },
  };
  for (let i = 0; i < 2; i++) {
    await s.hear(row(ada));
    await s.hear(row(namesake));
    await s.hear(takeover);
  }
  assert.deepEqual(
    s.sent.map(({ payload }) => payload.href),
    [`/bots/${namesake}?row=42`, "/company/decisions/d1"],
  );
  assert.equal(s.sent[0]?.payload.tag, `novogent-bot-${namesake}`);
  assert.equal(s.sent[0]?.payload.device, phone);
  assert.notEqual(s.sent[0]?.payload.id, s.sent[1]?.payload.id);
});

test("matching runs on two homes each reach every listener once, and a revoked home cannot block the other", async () => {
  const s = setup();
  const me = await s.person("Me");
  const other = await s.person("Other");
  const phone = await s.device(me);
  const laptop = await s.device(other);
  const run = (botId: string): Moment => ({
    kind: "note",
    eventId: "run-1",
    fact: {
      kind: "routine",
      botId,
      botName: "Ada",
      routineId: "r1",
      routine: "Brief",
      text: "Done",
    },
  });
  for (const id of [ada, namesake, ada, namesake]) await s.hear(run(id));
  assert.deepEqual(s.to().sort(), [phone, laptop, phone, laptop].sort());
  assert.equal(new Set(s.sent.map(({ payload }) => payload.id)).size, 4);
  s.clear();
  await s.store.db
    .update(hermesInstallation)
    .set({ revokedAt: new Date(s.clock.now) })
    .where(eq(hermesInstallation.id, "remote"));
  for (const session of [undefined, "chat-1"]) {
    await s.hear(reply(namesake, session));
    await s.hear(reply(ada, session));
  }
  assert.deepEqual(s.to().sort(), [phone, laptop].sort());
  assert.ok(s.sent.every(({ payload }) => payload.href === `/bots/${ada}`));
});

test("every push wakes a phone; a question keeps for an hour, a reply for a day", async () => {
  const s = setup();
  const me = await s.person("Me");
  await s.device(me);
  await s.hear(ask());
  await s.hear(reply());
  const routine: NoteFact = {
    kind: "routine",
    botId: ada,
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
  assert.equal(note?.payload.href, `/bots/${ada}`);
  assert.equal(note?.payload.tag, `novogent-bot-${ada}`);
  assert.equal(note?.payload.title, "ADA");
  assert.equal(found?.payload.href, `/bots/${ada}/routines/r1`);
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
  await s.notifier.setBot(me, ada, "off");
  await s.hear(reply(ada));
  await s.hear(reply(ada, "chat-1"));
  assert.deepEqual(s.to(), [theirs]);
  s.clear();
  await s.notifier.update(me, {
    hideContent: true,
    quietHours: { start: 11 * 60, end: 13 * 60 },
  });
  await s.reads(me, { timeZone: "UTC" });
  await s.hear(reply(bora));
  await s.hear(reply(bora, "chat-1"));
  const sent = s.sent.find((each) => each.device === mine);
  assert.equal(sent?.payload.body, "reply hidden (en)");
  assert.equal(sent?.payload.silent, true, "noon is inside 11:00 to 13:00");
  assert.equal(s.sent.find((each) => each.device === theirs)?.payload.silent, undefined);
  const overview = await s.notifier.overview(me, mine);
  assert.deepEqual(overview.bots, { default: "all", bots: { [ada]: "off" } });
  assert.deepEqual(overview.quietHours, { start: 660, end: 780, timeZone: "UTC" });
  assert.equal(overview.hideContent, true);
});

test("quiet hours follow the person's clock: the zone they chose, else their device's", async () => {
  const s = setup();
  const me = await s.person("Me");
  await s.device(me);
  await s.notifier.update(me, { quietHours: { start: 11 * 60, end: 13 * 60 } });
  // Noon in UTC is 15:00 in Istanbul, past the quiet hours, and 12:00 in Reykjavik, inside them.
  await s.reads(me, { deviceTimeZone: "Europe/Istanbul" });
  await s.hear(reply(ada));
  assert.equal(s.sent[0]?.payload.silent, undefined);
  s.clear();
  await s.reads(me, { timeZone: "Atlantic/Reykjavik" });
  await s.hear(reply(bora));
  assert.equal(s.sent[0]?.payload.silent, true);
});

test("a person who turns other Bots off hears only the Bots they chose, a later Bot included", async () => {
  const s = setup();
  const me = await s.person("Me");
  const phone = await s.device(me);
  await s.notifier.setBotDefault(me, "off");
  await s.notifier.setBot(me, ada, "all");
  await s.hear(reply(bora));
  await s.hear(reply(cleo));
  assert.deepEqual(s.to(), [], "bora and a Bot made later follow the person's level for others");
  await s.hear(reply(ada));
  assert.deepEqual(s.to(), [phone]);
  assert.deepEqual((await s.notifier.overview(me)).bots, {
    default: "off",
    bots: { [ada]: "all" },
  });
});

test("a device with its own Bot choices goes by them, starting from a copy of the person's", async () => {
  const s = setup();
  const me = await s.person("Me");
  const phone = await s.device(me);
  const laptop = await s.device(me);
  await s.notifier.setBot(me, ada, "needs");
  await s.notifier.setDevice(me, phone, { ownBots: true });
  await s.notifier.setBotDefault(me, "off", phone);
  await s.notifier.setBot(me, bora, "all", phone);
  await s.hear(reply(bora));
  assert.deepEqual(s.to().sort(), [laptop, phone].sort());
  s.clear();
  await s.hear(reply(cleo));
  assert.deepEqual(s.to(), [laptop], "the phone hears no other Bot");
  s.clear();
  await s.hear(ask());
  assert.deepEqual(s.to().sort(), [laptop, phone].sort(), "the copy kept ada at what needs them");
  const overview = await s.notifier.overview(me, phone);
  assert.deepEqual(overview.devices.find((each) => each.id === phone)?.bots, {
    default: "off",
    bots: { [ada]: "needs", [bora]: "all" },
  });
  assert.equal(overview.devices.find((each) => each.id === laptop)?.bots, null);

  s.clear();
  await s.notifier.setDevice(me, phone, { ownBots: false });
  await s.hear(reply(cleo));
  assert.deepEqual(s.to().sort(), [laptop, phone].sort(), "back to the person's choices");
  const stranger = await s.person("Stranger");
  await assert.rejects(s.notifier.setBot(stranger, ada, "off", phone), NotificationsError);
});

test("a Bot set to what needs the person tells only its questions, and a muted routine keeps quiet", async () => {
  const s = setup();
  const me = await s.person("Me");
  const phone = await s.device(me);
  await s.notifier.setBot(me, ada, "needs");
  await s.hear(reply(ada));
  assert.deepEqual(s.to(), []);
  await s.hear(ask());
  assert.deepEqual(s.to(), [phone]);
  s.clear();
  const found = (routineId: string): Moment => ({
    kind: "note",
    fact: {
      kind: "routine",
      botId: bora,
      botName: "BORA",
      routineId,
      routine: "Brief",
      text: "x",
    },
  });
  await s.notifier.setRoutine(me, bora, "r1", true);
  await s.hear(found("r1"));
  assert.deepEqual(s.to(), []);
  await s.hear(found("r2"));
  assert.deepEqual(s.to(), [phone]);
  s.clear();
  // A routine that delivers to the Bot Chat: its result is the Bot's reply there.
  await s.hear({
    kind: "note",
    fact: { kind: "reply", botId: bora, botName: "BORA", text: "Brief", routineId: "r1" },
  });
  assert.deepEqual(s.to(), []);
  assert.deepEqual((await s.notifier.overview(me)).mutedRoutines, [
    { botId: bora, routineId: "r1" },
  ]);
  await s.notifier.setRoutine(me, bora, "r1", false);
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
    const device = await s.notifier.register(me, await s.signIn(me), {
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
    assert.equal(payload.device, device);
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

test("a phone says that it shows progress only for the sign-in it signed up with", async () => {
  const s = setup();
  const me = await s.person("Me");
  const phone = await s.device(me);
  const shown = () => s.store.db.select().from(notificationProgress);
  await assert.rejects(
    s.notifier.setProgress(me, await s.signIn(me), phone, true),
    (error) => error instanceof NotificationsError && error.code === "NOT_FOUND",
  );
  assert.equal((await shown()).length, 0);
  await s.notifier.setProgress(me, s.sessionFor(phone), phone, true);
  await s.notifier.setProgress(me, s.sessionFor(phone), phone, true);
  assert.deepEqual(
    (await shown()).map(({ deviceId }) => deviceId),
    [phone],
  );
  await s.notifier.setProgress(me, s.sessionFor(phone), phone, false);
  assert.equal((await shown()).length, 0);
});

test("a note about a rule names no Bot and reaches only whoever it is for", async () => {
  const s = setup();
  const owner = await s.person("Owner");
  await s.store.db.update(user).set({ superadmin: true }).where(eq(user.id, owner));
  const member = await s.person("Member");
  const [ownersPhone, membersPhone] = [await s.device(owner), await s.device(member)];
  const about = { botId: "", botName: "" } as const;
  await s.hear({
    kind: "ask",
    key: "d1",
    fact: {
      ...about,
      kind: "rule",
      decisionId: "d1",
      title: "Prices",
      person: "Member",
      scope: "company",
      change: "changed",
      forOwner: true,
    },
  });
  assert.deepEqual(s.to(), [ownersPhone]);
  await s.hear({
    kind: "note",
    fact: {
      ...about,
      kind: "ruleSettled",
      forUser: member,
      title: "Prices",
      outcome: "undo",
      note: null,
    },
  });
  await s.hear({
    kind: "note",
    fact: { ...about, kind: "rulesWaiting", count: 2, forOwner: true },
  });
  assert.deepEqual(s.to(), [ownersPhone, membersPhone, ownersPhone]);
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
    botId: ada,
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
