import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { workUsage } from "@novogent/db/schema/work-usage";

import { testAccess, testPerson } from "../access/access.fixtures";
import { createCompanyCard } from "./company-board";
import { reviewBoard } from "./review-board.fixtures";
import { whoWorked } from "./who-worked";

const NOW = Date.now();
const MINUTE = 60_000;
const ago = (minutes: number) => new Date(NOW - minutes * MINUTE);

/** ada worked on two cards at once and answered in somebody's chat. */
async function setup(t: TestContext) {
  const board = await reviewBoard(t);
  const { source, db, ada, bora } = board;
  await testPerson(db, "mert", { on: [ada, bora] });
  const give = (title: string) =>
    createCompanyCard(source, { title, body: "", botId: ada, goalMode: false }, "mert");
  await give("Book the room");
  await give("Order the lunch");
  const row = {
    botId: ada,
    helper: false,
    endedAt: null,
    model: "big",
    service: "openrouter",
    cost: 0,
    calls: 1,
    inputTokens: 1,
    outputTokens: 1,
    cacheReadTokens: 0,
    reasoningTokens: 0,
    included: true,
    unpriced: false,
  };
  await db.insert(workUsage).values([
    // The board's own ids of the first two cards the stand-in makes.
    {
      ...row,
      sessionId: "r1",
      root: "r1",
      kind: "card",
      workId: "t-1",
      startedAt: ago(90),
      activeAt: ago(60),
    },
    {
      ...row,
      sessionId: "r2",
      root: "r2",
      kind: "card",
      workId: "t-2",
      startedAt: ago(80),
      activeAt: ago(50),
    },
    {
      ...row,
      sessionId: "c1",
      root: "c1",
      kind: "topic",
      workId: "c1",
      startedAt: ago(9000),
      activeAt: ago(20),
    },
  ]);
  const hub = await source.hermes();
  const rest = hub.api.request.bind(hub.api);
  hub.api.request = async (method, path, input) => {
    if (path !== "/api/plugins/novogent/usage/times") return rest(method, path, input);
    const spans = [[ago(25).getTime() / 1000, ago(20).getTime() / 1000]];
    return input.schema.parse({ times: [{ session: "c1", spans }] });
  };
  return {
    ...board,
    read: (bots: readonly string[]) => whoWorked({ ...source, access: testAccess(bots) }, 1, NOW),
  };
}

test("cards worked on at once stand beside each other, and a private chat is only busy", async (t) => {
  const { read, ada, bora } = await setup(t);
  const { bots } = await read([ada, bora]);
  assert.deepEqual(
    bots.map(({ botId, work }) => [
      botId,
      work.map((each) => [each.kind, each.name, each.id === null, (NOW - each.to) / MINUTE]),
    ]),
    [
      [
        ada,
        [
          ["card", "Book the room", false, 60],
          ["card", "Order the lunch", false, 50],
          ["busy", null, true, 20],
        ],
      ],
    ],
  );
});

test("a Bot the reader does not see is not in the list", async (t) => {
  const { read, bora } = await setup(t);
  assert.deepEqual((await read([bora])).bots, []);
});
