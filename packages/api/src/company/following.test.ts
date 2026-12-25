import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { chatWait } from "@novogent/db/schema/chat-waits";

import { testAccess, testPerson } from "../access/access.fixtures";
import { createCompanyCard } from "./company-board";
import { following, matterHistory } from "./following";
import { reviewBoard } from "./review-board.fixtures";

const NOW = Date.now();
const DAY_S = 86_400;

/**
 * ada has a routine that watches a page and made a card in one of its runs, with a second one that
 * names another card, and one that only works by its time.
 */
async function setup(t: TestContext) {
  const board = await reviewBoard(t);
  const { source, db, ada, bora } = board;
  await testPerson(db, "mert", { on: [ada, bora] });
  const give = (title: string) =>
    createCompanyCard(source, { title, body: "", botId: ada, goalMode: false }, "mert");
  const sofa = await give("Sofa delivery");
  const invoice = await give("Invoice from the printer");
  // The board's own ids of the first two cards the stand-in makes.
  board.detail("t-1").task.session_id = "local-1";
  const jobs = [
    {
      id: "r1",
      profile: "ada",
      name: "Look at the delivery",
      prompt: "Look.",
      enabled: true,
      monitor_url: "https://example.test/order",
    },
    { id: "r2", profile: "ada", name: "Ask the printer", prompt: "Ask about t-2.", enabled: true },
    { id: "r3", profile: "ada", name: "Morning notes", prompt: "Write notes.", enabled: true },
  ];
  const run = {
    id: "run-1",
    source: "cron",
    started_at: NOW / 1000 - 60,
    ended_at: NOW / 1000 - 30,
  };
  const hub = await source.hermes();
  const rest = hub.api.request.bind(hub.api);
  hub.api.request = async (method, path, input) => {
    if (path === "/api/cron/jobs") return input.schema.parse(jobs);
    if (path === "/api/profiles") return input.schema.parse({ profiles: [] });
    if (path === "/api/status")
      return input.schema.parse({ version: "1.0.7", gateway_running: true });
    if (path === "/api/plugins/novogent/routines/followed")
      return input.schema.parse({
        since: NOW / 1000 - 7 * DAY_S,
        routines: jobs.map(({ id }) => ({
          id,
          looked: id === "r1" ? 12 : 0,
          woke: id === "r1" ? 1 : 0,
          runs: id === "r1" ? [run] : [],
        })),
        made: { "local-1": "r1" },
      });
    if (path === "/api/sessions/run-1/messages")
      return input.schema.parse({
        messages: [{ role: "assistant", content: "It now comes on Thursday." }],
      });
    return rest(method, path, input);
  };
  const as = (bots: readonly string[]) => ({ ...source, access: testAccess(bots) });
  return { ...board, sofa: sofa.id, invoice: invoice.id, as };
}

test("a card and the routine it was made in are one matter whose history holds both", async (t) => {
  const { as, ada, sofa, invoice } = await setup(t);
  const { matters, partial } = await following(as([ada]), ada, NOW);
  assert.equal(partial, false);
  assert.deepEqual(
    matters.map(({ key, routines }) => [key, routines.map(({ id }) => id)]).toSorted(),
    [
      [`card:${sofa}`, ["r1"]],
      [`card:${invoice}`, ["r2"]],
    ].toSorted(),
    "a routine that works by its time alone follows nothing",
  );
  const matter = matters.find(({ key }) => key === `card:${sofa}`);
  assert.equal(matter?.title, "Sofa delivery");
  assert.equal(matter?.latest?.text, "It now comes on Thursday.");
  const looks = matter?.routines[0]?.looks;
  assert.deepEqual([looks?.looked, looks?.woke], [12, 1]);

  const history = await matterHistory(as([ada]), { botId: ada, matter: "routine:r1" }, NOW);
  assert.deepEqual([...new Set(history.map(({ kind }) => kind))].toSorted(), ["card", "run"]);
});

test("a reader sees nothing of a Bot they may not give work, nor another person's wait", async (t) => {
  const { as, ada, bora, db } = await setup(t);
  await db.insert(chatWait).values({
    id: "wait-1",
    botId: ada,
    topic: null,
    userId: "mert",
    condition: { kind: "time" },
    label: "the call",
    next: "Write the notes",
    until: new Date(NOW + 3_600_000),
  });
  await assert.rejects(following(as([bora]), ada, NOW), { code: "NOT_FOUND" });
  const { matters } = await following(as([ada]), ada, NOW);
  assert.ok(matters.every(({ waits }) => waits.length === 0));
  await assert.rejects(matterHistory(as([ada]), { botId: ada, matter: "wait:wait-1" }, NOW), {
    code: "NOT_FOUND",
  });
});
