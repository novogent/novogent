import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { session, user } from "@novogent/db/schema/auth";
import { notificationDevice, notificationProgress } from "@novogent/db/schema/notifications";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";

import type { RunningReply } from "../live/running-reply";
import type { NoteFact } from "../schemas/notifications";
import { AGAIN_MS, CHANGE_MS, LONG_MS, Progress } from "./progress";

// Progress on a fresh database with a clock the test moves: `phone` can draw it, `browser` cannot.

const START = Date.UTC(2026, 10, 29, 12, 0);
const stores: TestDatabase[] = [];
afterEach(() => {
  for (const store of stores.splice(0)) store.close();
});

interface Sent {
  device: string;
  urgency: string;
  progress: Record<string, unknown>;
  payload: Record<string, unknown>;
}

async function setup() {
  const store = createTestDatabase();
  stores.push(store);
  const { db } = store;
  await db.insert(user).values({ id: "deniz", name: "Deniz", email: "deniz@example.test" });
  await db.insert(session).values({
    id: "s1",
    token: "t1",
    userId: "deniz",
    expiresAt: new Date(START + 24 * 60 * 60_000),
    updatedAt: new Date(START),
  });
  for (const id of ["phone", "browser"])
    await db.insert(notificationDevice).values({
      id,
      userId: "deniz",
      sessionId: "s1",
      transport: "web-push",
      endpoint: `https://fcm.googleapis.com/${id}`,
      language: "en",
      label: id,
    });
  await db.insert(notificationProgress).values({ deviceId: "phone" });

  const clock = { now: START };
  const sent: Sent[] = [];
  const timers = new Set<{ at: number; run: () => void }>();
  let listening = true;
  const progress = new Progress({
    db,
    now: () => clock.now,
    later: (run, ms) => {
      const timer = { at: clock.now + ms, run };
      timers.add(timer);
      return () => void timers.delete(timer);
    },
    listenersOf: async () => new Map(listening ? [["deniz", ["phone", "browser"]]] : []),
    hears: async (userId, fact) => !("forUser" in fact) || fact.forUser === userId,
    settingOf: async () => ({
      hideContent: false,
      quietHours: null,
      botDefault: "all",
      calls: {
        on: false,
        asked: true,
        waiting: true,
        waitMinutes: 5,
        stopped: false,
        own: false,
        ownInQuietHours: false,
      },
    }),
    compose: (fact: NoteFact, _language, { hideContent }) =>
      fact.kind === "working"
        ? {
            title: fact.botName,
            body: `${fact.done}/${fact.total}${hideContent ? "" : ` ${fact.step ?? ""}`}`,
            actions: [{ id: "stop", label: "Stop" }],
          }
        : null,
    placeOf: () => ({ tag: "novogent-working-ada", href: "/bots/ada" }),
    send: async (device, text, { urgency }) => {
      const payload = JSON.parse(text);
      sent.push({ device: device.id, urgency, progress: payload.progress, payload });
    },
    failed: () => assert.fail("An update could not be sent"),
  });

  /** Lets the database and the sends under way finish. */
  const rest = async () => {
    for (let turn = 0; turn < 50; turn += 1) await new Promise(setImmediate);
  };
  return {
    sent,
    progress,
    rest,
    deafen() {
      listening = false;
    },
    async pass(ms: number) {
      const until = clock.now + ms;
      for (;;) {
        const next = [...timers].filter(({ at }) => at <= until).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        timers.delete(next);
        clock.now = Math.max(clock.now, next.at);
        next.run();
        await rest();
      }
      clock.now = until;
    },
    tell: (reply: RunningReply | null, lost?: true) =>
      progress.follow({ botId: "ada", botName: "Ada", reply, ...(lost ? { lost } : {}) }),
  };
}

const running = (done: number, by: string | null = null): RunningReply => ({
  startedAt: START,
  by,
  done,
  total: 5,
  step: `step ${done + 1}`,
  asks: [],
});

test("a reply shows after a minute, moves at most every half minute, and leaves as it ends", async () => {
  const s = await setup();
  s.tell(running(0));
  await s.pass(LONG_MS - 1);
  assert.equal(s.sent.length, 0);
  await s.pass(1);
  s.tell(running(1));
  s.tell(running(2));
  await s.pass(CHANGE_MS);
  s.tell(null);
  await s.rest();
  assert.deepEqual(
    s.sent.map(({ device, progress }) => [device, progress.body ?? "ended"]),
    [
      ["phone", "0/5 step 1"],
      ["phone", "2/5 step 3"],
      ["phone", "ended"],
    ],
  );
  const seqs = s.sent.map(({ progress }) => Number(progress.seq));
  assert.deepEqual(
    seqs,
    [...new Set(seqs)].sort((a, b) => a - b),
  );
  // Without a device beside `progress`, the phone's reader of notes passes the push over.
  assert.equal(s.sent[0]?.payload.device, undefined);
  assert.equal(s.sent[0]?.progress.device, "phone");
  assert.equal(s.sent[0]?.progress.locked, "0/5");
  await s.pass(AGAIN_MS * 2);
  assert.equal(s.sent.length, 3);
});

test("a short reply and one that answers somebody else show nothing", async () => {
  const s = await setup();
  s.tell(running(0));
  await s.pass(LONG_MS - 1);
  s.tell(null);
  await s.pass(LONG_MS);
  s.tell({ ...running(0, "ece"), startedAt: START });
  await s.pass(LONG_MS);
  assert.equal(s.sent.length, 0);
});

test("a chat that cannot be read says nothing until it can, then says where it stands", async () => {
  const s = await setup();
  s.tell(running(1));
  await s.pass(LONG_MS);
  s.tell(running(1), true);
  await s.pass(AGAIN_MS * 3);
  assert.equal(s.sent.length, 1);
  s.tell(running(4));
  await s.pass(1_000);
  assert.equal(s.sent.at(-1)?.progress.done, 4);
  await s.pass(AGAIN_MS);
  assert.equal(s.sent.length, 3, "the present state goes out again");
});

test("a line whose end was missed moves on to the next reply without another minute", async () => {
  const s = await setup();
  s.tell(running(4));
  await s.pass(LONG_MS);
  s.tell(running(4), true);
  await s.pass(CHANGE_MS);
  s.tell({ ...running(0), startedAt: START + LONG_MS + CHANGE_MS });
  await s.pass(1_000);
  assert.equal(s.sent.length, 2);
  assert.equal(s.sent.at(-1)?.progress.startedAt, START + LONG_MS + CHANGE_MS);
});

test("a person who stops hearing the Bot loses the line", async () => {
  const s = await setup();
  s.tell(running(1));
  await s.pass(LONG_MS);
  s.deafen();
  s.tell(running(2));
  await s.pass(CHANGE_MS);
  assert.deepEqual(s.sent.at(-1)?.progress, {
    device: "phone",
    job: "novogent-working-ada",
    seq: s.sent.at(-1)?.progress.seq,
    ended: true,
  });
});
