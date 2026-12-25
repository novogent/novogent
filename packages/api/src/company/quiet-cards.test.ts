import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { orgMember } from "@novogent/db/schema/organization";

import { testPerson } from "../access/access.fixtures";
import { recordActions } from "./actions";
import { noteSteps } from "./card-steps";
import { companyBoard, companyCard, createCompanyCard } from "./company-board";
import { followOverdue } from "./overdue";
import { reviewBoard } from "./review-board.fixtures";

const MINUTE = 60_000;

async function setup(t: TestContext) {
  const board = await reviewBoard(t);
  const { source, db, ada, bora, work } = board;
  await testPerson(db, "ece", { on: [ada, bora] });
  await db.insert(orgMember).values({ id: `bot:${bora}`, reportsTo: `bot:${ada}` });
  const { id } = await createCompanyCard(
    source,
    { botId: bora, title: "Check the prices", body: "", goalMode: false },
    "ece",
  );
  const begun = Date.now();
  work.start(id);
  const logged: string[] = [];
  const look = followOverdue(source, (line) => logged.push(line));
  await look(begun);
  const cards = async () => (await companyBoard(source)).columns.flatMap((column) => column.cards);
  const step = async (minute: number, tool: string, outcome: "ok" | "error" | null) => {
    const at = begun + minute * MINUTE;
    const call = `call-${minute}`;
    const report = {
      steps: [{ card: id, tool, call, at }],
      read: [],
      actions: outcome
        ? [
            {
              tool,
              outcome,
              summary: "query: prices",
              reason: outcome === "ok" ? null : "The site did not answer",
              duration_ms: 1,
              at,
              session: "s1",
              call,
              unattended: true,
              card: id,
              repeat: null,
            },
          ]
        : [],
    };
    await recordActions(db, bora, report, at, await noteSteps(source, bora, report, at));
  };
  return { ...board, id, begun, look, logged, cards, step };
}

test("a run whose calls keep failing gives one card to the Bot above, and the board says who looks", async (t) => {
  const { source, id, ada, begun, look, logged, cards, step, detail } = await setup(t);
  for (const minute of [5, 15, 25, 35]) await step(minute, "web_search", "error");
  await look(begun + 45 * MINUTE);
  await look(begun + 65 * MINUTE);
  assert.deepEqual(logged, []);
  const asked = (await cards()).filter((card) => card.id !== id);
  assert.deepEqual(
    asked.map(({ botId, title }) => [botId, title]),
    [[ada, "See why this went quiet: Check the prices"]],
  );
  const words = detail(asked[0]?.id ?? "").task.body ?? "";
  assert.equal(words.match(/web_search failed/g)?.length, 3);
  const { status, quiet } = await companyCard(source, id);
  assert.deepEqual([status, quiet?.botId], ["running", ada]);
  await step(66, "web_search", "ok");
  assert.equal((await companyCard(source, id)).quiet, undefined);
});

test("a run that gets on or waits for a long step asks nobody", async (t) => {
  const { id, begun, look, cards, step } = await setup(t);
  await step(20, "web_search", "ok");
  await step(21, "terminal", null);
  await look(begun + 45 * MINUTE);
  await look(begun + 100 * MINUTE);
  assert.deepEqual(
    (await cards()).map((card) => card.id),
    [id],
  );
});
