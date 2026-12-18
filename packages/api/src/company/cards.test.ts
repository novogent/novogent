import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { botCard } from "@novogent/db/schema/cards";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { eq } from "drizzle-orm";

import { CardDesk, CardTimeRefused, raiseCardArgs, type CardHermes } from "./cards";

// Cards through the desk the plugin's raise_card and the cards router call: what shows, what waits,
// what a person's rating and postponing tell the Bot, and what the desk refuses.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
let store: TestDatabase;
let at: number;
let published: Record<string, string>;
let desk: CardDesk;

beforeEach(async () => {
  store = createTestDatabase();
  await store.db.insert(user).values({ id: "user-1", name: "Deniz", email: "deniz@example.test" });
  at = Date.UTC(2026, 11, 2, 7, 0);
  published = {};
  const hermes: CardHermes = {
    publishRatings: async (content) => {
      published = JSON.parse(content);
    },
    botName: async (botId) => botId,
  };
  desk = new CardDesk(store.db, async () => hermes, { now: () => at });
});
afterEach(() => {
  desk.stop();
  store.close();
});

const raise = (profile: string, args: Record<string, unknown>) =>
  desk.raise(profile, raiseCardArgs.parse(args));

const toldAt = async (id: unknown) => {
  const [row] = await store.db
    .select()
    .from(botCard)
    .where(eq(botCard.id, String(id)));
  return row?.toldAt?.getTime() ?? null;
};

test("another Bot's open card stays one card, and stale cards close by themselves", async () => {
  await raise("ada", { kind: "follow_up", title: "Call the bank back" });
  const again = await raise("memory-keeper", { kind: "follow_up", title: "call the bank back" });
  assert.equal(again.raised, false);
  assert.match(String(again.message), /Another Bot/);
  await raise("ada", {
    kind: "deadline",
    title: "File the VAT return",
    due_at: new Date(at + 2 * DAY).toISOString(),
  });

  at += 9 * DAY - 1;
  assert.equal((await desk.list()).cards.length, 2, "a deadline stays a week past its date");
  at += 1;
  assert.deepEqual(
    (await desk.list()).cards.map((card) => card.title),
    ["Call the bank back"],
  );
  at += 81 * DAY;
  assert.deepEqual(await desk.list(), { cards: [], later: 0 });
});

test("a deadline raised early is told again a day before it falls due, a late one once", async () => {
  const due = at + 3 * DAY;
  const early = await raise("ada", {
    kind: "deadline",
    title: "File the VAT return",
    due_at: new Date(due).toISOString(),
  });
  const late = await raise("ada", {
    kind: "deadline",
    title: "Send the invoice",
    due_at: new Date(at + 2 * HOUR).toISOString(),
  });
  await desk.start();
  const raisedAt = at;
  assert.equal(await toldAt(early.id), raisedAt);
  assert.equal(await toldAt(late.id), raisedAt);

  at += HOUR;
  await desk.start();
  assert.equal(
    await toldAt(late.id),
    raisedAt,
    "a deadline told within its last day is not told again",
  );

  at = due - DAY;
  await desk.start();
  assert.equal(await toldAt(early.id), at);
  at += HOUR;
  await desk.start();
  assert.equal(await toldAt(early.id), due - DAY, "the second notice comes once");
});

test("cards show the brief first, a repeat stays one card, and a new brief retires the old", async () => {
  await raise("ada", { kind: "follow_up", title: "Call the bank back" });
  await raise("ada", {
    kind: "deadline",
    title: "File the VAT return",
    due_at: "2026-12-05T17:00:00+03:00",
  });
  const brief = await raise("bora", { kind: "brief", title: "Tuesday", body: "- Ship it" });
  assert.equal(brief.raised, true);
  const again = await raise("ada", { kind: "follow_up", title: "call the bank back " });
  assert.equal(again.raised, false);

  at += HOUR;
  await raise("bora", { kind: "brief", title: "Wednesday" });
  const { cards, later } = await desk.list();
  assert.deepEqual(
    cards.map((card) => [card.kind, card.title]),
    [
      ["brief", "Wednesday"],
      ["deadline", "File the VAT return"],
      ["follow_up", "Call the bank back"],
    ],
  );
  assert.equal(later, 0);
  assert.equal(cards[1]?.dueAt, Date.parse("2026-12-05T14:00:00Z"));
});

test("a deadline needs its date, and a follow-up held back shows at its time", async () => {
  assert.equal(raiseCardArgs.safeParse({ kind: "deadline", title: "Taxes" }).success, false);
  await raise("ada", {
    kind: "follow_up",
    title: "Ask about the quote",
    show_at: new Date(at + 2 * HOUR).toISOString(),
  });
  assert.deepEqual(await desk.list(), { cards: [], later: 1 });
  at += 2 * HOUR;
  assert.equal((await desk.list()).cards.length, 1);
});

test("a rating and repeated postponing reach the Bot's section, and done or postponed undoes", async () => {
  await raise("ada", { kind: "follow_up", title: "Call the bank back" });
  await raise("ada", { kind: "follow_up", title: "Order paper" });
  const [first, second] = (await desk.list()).cards;
  assert.ok(first && second);

  await desk.rate(first.id, "helpful", "user-1");
  assert.match(published.ada ?? "", /Helpful: "Order paper"|Helpful: "Call the bank back"/);
  assert.equal(published.bora, undefined, "a Bot with nothing rated gets no section");

  await assert.rejects(desk.postpone(second.id, at - 1, "user-1"), CardTimeRefused);
  await assert.rejects(desk.postpone(second.id, at + 40 * 24 * HOUR, "user-1"), CardTimeRefused);
  await desk.postpone(second.id, at + HOUR, "user-1");
  assert.deepEqual(
    (await desk.list()).cards.map((card) => card.id),
    [first.id],
  );
  await desk.restore(second.id);
  at += 1;
  await desk.postpone(second.id, at + HOUR, "user-1");
  at += HOUR;
  await desk.postpone(second.id, at + HOUR, "user-1");
  assert.match(published.ada ?? "", /Postponed more than once: "/);

  await desk.done(first.id, "user-1");
  assert.equal((await desk.list()).cards.length, 0);
  await desk.restore(first.id);
  assert.equal((await desk.list()).cards.length, 1);
});
