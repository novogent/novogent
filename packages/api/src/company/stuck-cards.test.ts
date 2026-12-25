import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { botCard } from "@novogent/db/schema/cards";
import { orgMember } from "@novogent/db/schema/organization";

import { testPerson } from "../access/access.fixtures";
import { companyBoard, createCompanyCard } from "./company-board";
import { botIdOf } from "./identity";
import { followOverdue } from "./overdue";
import { reviewBoard } from "./review-board.fixtures";

const HOUR = 60 * 60_000;

/** A card of bora's that stopped now; ada stands above bora, and the company's main Bot above all. */
async function setup(t: TestContext) {
  const board = await reviewBoard(t);
  const { source, db, ada, bora, work } = board;
  const main = botIdOf(await source.hermes(), "default");
  await testPerson(db, "ece", { on: [ada, bora, main] });
  await db.insert(orgMember).values({ id: `bot:${bora}`, reportsTo: `bot:${ada}` });
  const { id } = await createCompanyCard(
    source,
    { botId: bora, title: "Order the paper", body: "", goalMode: false },
    "ece",
  );
  work.start(id);
  work.block(id, "The shop asks for a tax number.");
  const stopped = Date.now();
  const logged: string[] = [];
  const server = () => followOverdue(source, (line) => logged.push(line));
  let look = server();
  return {
    ...board,
    main,
    id,
    logged,
    look: (hours: number) => look(stopped + hours * HOUR),
    /** A new process, which holds nothing in memory. */
    restart() {
      look = server();
    },
    /** The Bots asked so far with their cards, in order. */
    async asked() {
      const { columns } = await companyBoard(source);
      return columns
        .flatMap(({ cards }) => cards)
        .filter((card) => card.id !== id)
        .sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }))
        .map((card) => ({ botId: card.botId, id: card.id }));
    },
    shown: () => db.select().from(botCard),
  };
}

test("a card that stays stuck goes up one Bot at a time, then to its person, and a restart repeats nothing", async (t) => {
  const s = await setup(t);
  await s.look(25);
  s.restart();
  await s.look(60);
  const [first] = await s.asked();
  assert.deepEqual(
    (await s.asked()).map(({ botId }) => botId),
    [s.ada],
    "an open card is not asked about again",
  );
  s.work.finish(first?.id ?? "", "I found no number.");
  await s.look(61);
  await s.look(84);
  assert.equal((await s.asked()).length, 1, "the Bot's answer gets a day");
  s.restart();
  await s.look(86);
  const [, second] = await s.asked();
  assert.equal(second?.botId, s.main);
  s.work.finish(second?.id ?? "", "Nor did I.");
  await s.look(87);
  await s.look(112);
  s.restart();
  await s.look(140);
  assert.equal((await s.asked()).length, 2);
  assert.deepEqual(
    (await s.shown()).map(({ kind, forUser, taskId, botId, doneAt }) => [
      kind,
      forUser,
      taskId,
      botId,
      doneAt,
    ]),
    [["follow_up", "ece", s.id, s.bora, null]],
  );
  s.work.finish(s.id, "Ordered.");
  await s.look(141);
  assert.notEqual((await s.shown())[0]?.doneAt, null, "it goes once the card moved on");
  assert.deepEqual(s.logged, []);
});

test("a card that somebody moved on is not raised, and a card opened here gets none about itself", async (t) => {
  const s = await setup(t);
  await s.look(25);
  const [first] = await s.asked();
  s.work.start(first?.id ?? "");
  s.work.block(first?.id ?? "", "Only a person can give the number.");
  await s.look(60);
  assert.equal((await s.asked()).length, 1, "the opened card is stuck too and gets no card");
  s.work.finish(s.id, "Ordered.");
  s.work.finish(first?.id ?? "", "It goes on.");
  await s.look(61);
  await s.look(100);
  assert.equal((await s.asked()).length, 1);
  assert.deepEqual(await s.shown(), []);
  assert.deepEqual(s.logged, []);
});

test("a card that cannot be read holds back no other, and a new stop starts the day again", async (t) => {
  const s = await setup(t);
  const { id: other } = await createCompanyCard(
    s.source,
    { botId: s.bora, title: "Book the room", body: "", goalMode: false },
    "ece",
  );
  s.work.start(other);
  s.work.block(other, "Which day?");
  await s.look(1);
  // It goes on and stops again before the next look.
  s.work.start(s.id);
  s.work.block(s.id, "The shop asks for an address.");
  s.detail(s.id).events.push({
    id: 99,
    kind: "blocked",
    payload: { reason: "The shop asks for an address." },
    created_at: Math.floor(Date.now() / 1000) + 20 * 60 * 60,
  });
  await s.look(25);
  const raised = async () => (await s.asked()).filter(({ id }) => id !== other).length;
  assert.equal(await raised(), 1, "only the card that stood still is raised");
  s.restart();
  s.unread.add(other);
  await s.look(46);
  assert.equal(await raised(), 2);
  assert.equal(s.logged.length, 1);
});

test("two stuck cards of one title share what their person is shown until both go on", async (t) => {
  const s = await setup(t);
  // Nobody stands above the main Bot, so its cards go to their person at once.
  const cards: string[] = [];
  for (let made = 0; made < 2; made += 1) {
    const { id } = await createCompanyCard(
      s.source,
      { botId: s.main, title: "Pay the bill", body: "", goalMode: false },
      "ece",
    );
    s.work.start(id);
    s.work.block(id, "Which account?");
    cards.push(id);
  }
  await s.look(25);
  const open = async () => (await s.shown()).filter(({ doneAt }) => doneAt === null).length;
  assert.equal(await open(), 1);
  s.work.finish(cards[0] ?? "", "Paid.");
  await s.look(26);
  assert.equal(await open(), 1);
  s.work.finish(cards[1] ?? "", "Paid.");
  await s.look(27);
  assert.equal(await open(), 0);
});
