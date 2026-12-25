import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { botCard } from "@novogent/db/schema/cards";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { company } from "@novogent/hermes";
import { eq } from "drizzle-orm";

import { BindingError } from "./bindings";
import {
  cardDesk,
  CardDesk,
  cardHermes,
  CardNotFound,
  raiseCardArgs,
  type CardHermes,
} from "./cards";
import { companyCard } from "./company-board";
import { ToolRefusal } from "./desk";
import { enrollmentFixture } from "./enrollment.fixtures";
import { PutOffTimeRefused } from "./put-off";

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
  await store.db.insert(user).values([
    { id: "user-1", name: "Deniz", email: "deniz@example.test" },
    { id: "user-2", name: "Mert", email: "mert@example.test" },
  ]);
  at = Date.UTC(2026, 11, 2, 7, 0);
  published = {};
  const hermes: CardHermes = {
    withTask: async () => assert.fail("Unexpected linked task"),
    publishRatings: async (content) => {
      published = content;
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

test("a Bot reads how a private card was taken without its title, and a shared one by name", async () => {
  const card = (title: string) => raiseCardArgs.parse({ kind: "follow_up", title });
  const own = await desk.raise("ada", card("Call the clinic"), "user-1");
  const shared = await desk.raise("ada", card("Renew the domain"));
  for (const { id } of [own, shared]) await desk.rate(String(id), { rating: "helpful" }, "user-1");
  const text = published.ada ?? "";
  assert.match(text, /"Renew the domain"/);
  assert.match(text, /"a private follow_up card"/);
  assert.ok(!text.includes("clinic"), "every conversation of the Bot reads this");
});

test("a reason why a card was no use reaches the Bot, and a private card's sentence never does", async () => {
  const card = (title: string) => raiseCardArgs.parse({ kind: "follow_up", title });
  const own = String((await desk.raise("ada", card("Call the clinic"), "user-1")).id);
  const shared = String((await desk.raise("ada", card("Invoice 88 is open"))).id);
  const said = { rating: "not_helpful", reason: "small", note: "Nothing under 100" } as const;
  await desk.rate(own, { ...said, note: "My doctor told me" }, "user-1");
  assert.equal((await desk.rate(shared, said, "user-1")).reason, "small");
  const text = published.ada ?? "";
  assert.match(text, /"Invoice 88 is open" \(too small, "Nothing under 100"\)/);
  assert.match(text, /"a private follow_up card" \(too small\)/);
  assert.ok(!text.includes("doctor"));

  const helpful = await desk.rate(shared, { ...said, rating: "helpful" }, "user-1");
  assert.deepEqual([helpful.reason, helpful.note], [undefined, undefined]);
});

test("a Bot nobody answered for two weeks raises one follow-up a week, until somebody does", async () => {
  const byBot = (title: string, more: Record<string, unknown> = {}) =>
    desk.raiseByBot("ada", raiseCardArgs.parse({ kind: "follow_up", title, ...more }), null);
  for (const title of ["One", "Two", "Three"]) await byBot(title);
  at += 14 * DAY;
  assert.equal((await byBot("Four")).raised, true);
  const quieter = async () =>
    (await desk.list()).cards.filter((card) => card.quieter).map((card) => card.title);
  assert.deepEqual(await quieter(), ["Four"], "it says so once");
  at += DAY;
  await assert.rejects(byBot("Five"), ToolRefusal);
  const due = new Date(at + DAY).toISOString();
  assert.equal((await byBot("Tax", { kind: "deadline", due_at: due })).raised, true);
  at += 6 * DAY;
  assert.equal((await byBot("Five")).raised, true);
  assert.deepEqual(await quieter(), ["Four"]);

  const five = (await desk.list()).cards.find((card) => card.title === "Five");
  await desk.rate(String(five?.id), { rating: "helpful" }, "user-1");
  assert.equal((await byBot("Six")).raised, true);
  assert.equal((await byBot("Seven")).raised, true);
});

test("a reminder keeps its own board and Bot across namesakes, duplicate replies and disconnects", async (t) => {
  const { db, owner, installations, connect, roster, second } = await enrollmentFixture(t);
  const first = await installations.resolve();
  const root = await mkdtemp(join(tmpdir(), "novogent-card-ratings-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  first.install.home = root;
  const discover = second.discover;
  second.discover = async () => {
    const home = await discover();
    return {
      ...home,
      profiles: home.profiles.map((item) => ({
        ...item,
        profile: { ...item.profile, display_name: "Remote reviewer" },
      })),
    };
  };
  const link = connect();
  await installations.attachRemote(link);
  const [a, b] = await roster();
  assert.ok(a && b && a.id !== b.id && a.profileName === b.profileName);
  const source = { db, installations, hermes: installations.resolve };
  const cards = cardDesk(source);
  const id = "shared-id";
  const calls: string[] = [];
  let remoteId = id;
  for (const [hub, title] of [
    [first, "Local"],
    [second, "Remote"],
  ] as const) {
    hub.api.request = async (method, path, input) => {
      assert.equal(method, "GET");
      assert.equal(path, "/api/plugins/kanban/tasks/" + id);
      calls.push(title);
      return input.schema.parse({
        task: { id: hub === second ? remoteId : id, title, status: "ready", assignee: "default" },
        comments: [],
        events: [],
        links: { parents: [], children: [] },
        link_tasks: [],
      });
    };
  }
  const remind = (botId: string, title: string) =>
    cards.raise(botId, raiseCardArgs.parse({ kind: "follow_up", title, card_id: id }));
  await remind(a.id, "Local review");
  calls.length = 0;
  const [made, repeat] = await Promise.all([
    remind(b.id, "Remote review"),
    remind(b.id, "Remote review"),
  ]);
  assert.equal(made.id, repeat.id);
  assert.deepEqual([made.raised, repeat.raised].sort(), [false, true]);
  const reminders = (await cards.list()).cards;
  assert.equal(reminders.length, 2);
  const local = reminders.find((card) => card.botId === a.id);
  const remote = reminders.find((card) => card.botId === b.id);
  assert.ok(local && local.taskId === id);
  assert.ok(remote?.taskId && remote.taskId !== id);
  assert.equal((await companyCard(source, remote.taskId)).title, "Remote");
  assert.ok(calls.every((title) => title === "Remote"));
  assert.equal(await cardHermes(source).botName(b.id), "Remote reviewer");

  await cards.rate(local.id, { rating: "helpful" }, owner.user.id);
  await cards.rate(remote.id, { rating: "helpful" }, owner.user.id);
  const sections = await cards.ratings();
  assert.match(sections[b.id] ?? "", /Remote review/);
  const saved = await readFile(company.companyFilePath(first, "card-ratings.json"), "utf8");
  assert.deepEqual(JSON.parse(saved), { [a.id]: sections[a.id] });
  assert.equal((await cards.done(remote.id, owner.user.id)).taskId, remote.taskId);
  await assert.rejects(cards.done(remote.id, owner.user.id), CardNotFound);
  assert.equal((await cards.restore(remote.id, owner.user.id)).taskId, remote.taskId);

  remoteId = "different";
  await assert.rejects(remind(b.id, "Wrong task"), ToolRefusal);
  link.close();
  await assert.rejects(remind(b.id, "Offline"), BindingError);
  assert.ok(calls.every((title) => title === "Remote"));
  assert.equal((await cards.list()).cards.length, 2);
});

test("a rating and repeated postponing reach the Bot's section, and done or postponed undoes", async () => {
  await raise("ada", { kind: "follow_up", title: "Call the bank back" });
  await raise("ada", { kind: "follow_up", title: "Order paper" });
  const [first, second] = (await desk.list()).cards;
  assert.ok(first && second);

  await desk.rate(first.id, { rating: "helpful" }, "user-1");
  assert.match(published.ada ?? "", /Helpful: "Order paper"|Helpful: "Call the bank back"/);
  assert.equal(published.bora, undefined, "a Bot with nothing rated gets no section");

  await assert.rejects(desk.postpone(second.id, at - 1, "user-1"), PutOffTimeRefused);
  await assert.rejects(desk.postpone(second.id, at + 40 * DAY, "user-1"), PutOffTimeRefused);
  await desk.postpone(second.id, at + HOUR, "user-1");
  await desk.restore(second.id, "user-1");
  at += 1;
  await desk.postpone(second.id, at + HOUR, "user-1");
  at += HOUR;
  await desk.postpone(second.id, at + HOUR, "user-1");
  assert.match(published.ada ?? "", /Postponed more than once: "/);

  await desk.done(first.id, "user-1");
  assert.equal((await desk.list()).cards.length, 1);
  await desk.restore(first.id, "user-1");
  assert.equal((await desk.list()).cards.length, 2);
});

test("a card keeps why, its sources and replies, and one with a source nobody can open is refused", async () => {
  const card = {
    kind: "follow_up",
    title: "Answer the printer",
    why: "They start tomorrow.",
    sources: [{ title: "Their mail", link: "https://mail.example.test/1" }],
    replies: ["Write them a yes", "Write them a yes"],
  };
  await raise("ada", card);
  const [shown] = (await desk.list()).cards;
  assert.equal(shown?.why, card.why);
  assert.deepEqual(shown?.sources, card.sources);
  assert.deepEqual(shown?.replies, ["Write them a yes"]);
  for (const link of ["http://a.test", "javascript:alert(1)", "/settings/models", "/bots/ada"])
    assert.equal(
      raiseCardArgs.safeParse({ ...card, sources: [{ title: "x", link }] }).success,
      false,
      link,
    );
  assert.equal(raiseCardArgs.safeParse({ ...card, replies: ["a", "b", "c", "d"] }).success, false);
});

test("a postponed card waits for one person only and is back for them on top", async () => {
  const seen = async (person: string) => {
    const { cards, later, putOff } = await desk.list(undefined, person);
    return {
      cards: cards.map((card) => card.title),
      later,
      off: putOff?.map((card) => card.title),
    };
  };
  await raise("ada", { kind: "follow_up", title: "Order paper" });
  at += 1;
  await raise("ada", { kind: "follow_up", title: "Call the bank back" });
  const paper = (await desk.list()).cards.find((card) => card.title === "Order paper");
  assert.ok(paper);
  assert.equal((await desk.postpone(paper.id, at + HOUR, "user-1")).showAt, at + HOUR);
  assert.deepEqual(await seen("user-1"), {
    cards: ["Call the bank back"],
    later: 1,
    off: ["Order paper"],
  });
  const all = { cards: ["Call the bank back", "Order paper"], later: 0, off: undefined };
  assert.deepEqual(await seen("user-2"), all);

  await desk.restore(paper.id, "user-2");
  assert.equal((await seen("user-1")).later, 1, "nobody else brings it back");
  at += HOUR;
  assert.deepEqual(await seen("user-1"), {
    ...all,
    cards: ["Order paper", "Call the bank back"],
  });
});
