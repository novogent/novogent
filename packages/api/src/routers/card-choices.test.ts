import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { call, ORPCError } from "@orpc/server";

import { testAccess } from "../access/access.fixtures";
import { authorityOf } from "../access/authority";
import { offerChoices, type RoutineSwitch } from "../company/card-choices";
import { planBoard } from "../company/plan-board.fixtures";
import { appRouter } from "./index";

const PEOPLE = ["ada", "bora"];
const NO_ROUTINES: RoutineSwitch = { read: async () => null, set: async () => undefined };

async function offered(t: TestContext) {
  const board = await planBoard(t);
  const { bot, source, rows } = board;
  const mert = await board.person("mert", PEOPLE);
  const input = { title: "Launch post", body: "", botId: bot("ada"), goalMode: false };
  const card = await call(appRouter.board.create, input, mert);
  rows[0]!.status = "blocked";
  board.event("t-1", "blocked", { reason: "Who goes on?" });
  await offerChoices(
    { ...source, access: testAccess(PEOPLE.map(bot)) },
    bot("ada"),
    {
      id: card.id,
      text: "I am stuck. Who goes on?",
      choices: [{ do: "give", botId: bot("bora") }, { do: "done" }],
    },
    NO_ROUTINES,
    mert.context.session?.user.id ?? null,
  );
  const list = () => call(appRouter.cardChoices.list, { id: card.id }, mert);
  return { ...board, mert, card, list };
}

test("a press gives the card to the other Bot, is kept with who pressed it, and Undo gives it back", async (t) => {
  const { rows, mert, list } = await offered(t);
  const [set] = await list();
  assert.deepEqual(
    set?.options.map(({ state }) => state),
    ["open", "open"],
  );
  const [pressed] = await call(appRouter.cardChoices.press, { id: set!.id, index: 0 }, mert);
  assert.equal(rows[0]?.assignee, "bora");
  assert.equal(pressed?.pressed?.index, 0);
  assert.ok(pressed?.pressed?.by);
  await assert.rejects(
    call(appRouter.cardChoices.press, { id: set!.id, index: 1 }, mert),
    (error: unknown) => error instanceof ORPCError && error.code === "CHOICE_STALE",
  );
  const [back] = await call(appRouter.cardChoices.undo, { id: set!.id }, mert);
  assert.equal(rows[0]?.assignee, "ada");
  assert.equal(back?.pressed, null);
});

test("a comment another person's Bot leaves makes the card run with that person's rights", async (t) => {
  const { bot, source, card, person } = await offered(t);
  const olga = (await person("olga", PEOPLE)).context.session?.user.id ?? null;
  await offerChoices(
    { ...source, access: testAccess(PEOPLE.map(bot)) },
    bot("bora"),
    { id: card.id, text: "Or close it?", choices: [{ do: "done" }] },
    NO_ROUTINES,
    olga,
  );
  assert.equal(await authorityOf(source.db, { kind: "card", cardId: card.id }), olga);
});

test("a choice under a card that changed since does nothing, and one it reached already says so", async (t) => {
  const { card, rows, mert, list } = await offered(t);
  await call(appRouter.board.move, { id: card.id, to: "done" }, mert);
  const [set] = await list();
  assert.deepEqual(
    set?.options.map(({ state }) => state),
    ["changed", "done"],
  );
  await assert.rejects(
    call(appRouter.cardChoices.press, { id: set!.id, index: 0 }, mert),
    (error: unknown) => error instanceof ORPCError && error.code === "CHOICE_STALE",
  );
  assert.equal(rows[0]?.assignee, "ada");
  assert.equal((await list())[0]?.pressed, null);
});
