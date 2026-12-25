import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { botAction } from "@novogent/db/schema/actions";
import { personalLook } from "@novogent/db/schema/routine-help";
import { workUsage } from "@novogent/db/schema/work-usage";
import { z } from "zod";

import { testAccess, testPerson } from "../access/access.fixtures";
import { betweenBots } from "./between-bots";
import { createCompanyCard } from "./company-board";
import { reviewBoard } from "./review-board.fixtures";

const NOW = Date.now();

const question = (
  session: string,
  call: string,
  to: string,
  over: Record<string, unknown> = {},
) => ({
  session,
  call,
  to,
  message: `${call}?`,
  at: NOW / 1000 - 60,
  state: "answered",
  reply: "Yes.",
  ...over,
});

/** ada works on a card for mert and asks bora in it; the plugin answers with what is in `asked`. */
async function setup(t: TestContext) {
  const board = await reviewBoard(t);
  const { source, db, ada, bora } = board;
  await testPerson(db, "mert", { on: [ada, bora] });
  const card = await createCompanyCard(
    source,
    { title: "Book the room", body: "", botId: ada, goalMode: false },
    "mert",
  );
  const at = new Date(NOW - 60_000);
  const row = {
    botId: ada,
    tool: "ask_teammate",
    outcome: "ok" as const,
    summary: "",
    durationMs: 5,
  };
  await db.insert(botAction).values([
    { ...row, id: "a1", session: "run-1", call: "c1", card: card.id, unattended: true, at },
    { ...row, id: "a2", session: "routine-1", call: "r1", card: null, unattended: true, at },
    { ...row, id: "a3", session: "chat-1", call: "p1", card: null, unattended: false, at },
  ]);
  const none = {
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
  await db.insert(workUsage).values({
    ...none,
    botId: ada,
    sessionId: "run-1",
    kind: "card",
    // The board's own id of the first card the stand-in makes.
    workId: "t-1",
    root: "run-1",
    helper: false,
    startedAt: at,
    activeAt: at,
  });
  const asked = [
    question("run-1", "c1", "bora"),
    question("routine-1", "r1", "bora", { state: "open", reply: null }),
    question("chat-1", "p1", "bora"),
  ];
  const hub = await source.hermes();
  const board1 = hub.api.request.bind(hub.api);
  hub.api.request = async (method, path, input) => {
    if (path !== "/api/plugins/novogent/talk/asked") return board1(method, path, input);
    const { sessions } = z
      .object({
        sessions: z.array(z.object({ id: z.string(), calls: z.array(z.string()).nullable() })),
      })
      .parse(input.body);
    return input.schema.parse({
      asked: asked.filter(({ session, call }) =>
        sessions.some(({ id, calls }) => id === session && (!calls || calls.includes(call))),
      ),
    });
  };
  const read = (bots: readonly string[], cardId?: string) =>
    betweenBots({ ...source, access: testAccess(bots) }, { cardId }, NOW);
  return { ...board, card: card.id, read };
}

test("a card shows what its Bot asked and what came back, to whoever sees both Bots", async (t) => {
  const { read, card, ada, bora } = await setup(t);
  const { talks, unread } = await read([ada, bora], card);
  assert.deepEqual(unread, []);
  assert.deepEqual(
    talks.map(({ botId, to, message, state, reply }) => [
      botId,
      to[0]?.botId,
      message,
      state,
      reply,
    ]),
    [[ada, bora, "c1?", "answered", "Yes."]],
  );
  assert.deepEqual((await read([ada], card)).talks, [], "bora is not the reader's to know of");
  await assert.rejects(read([bora], card), { code: "NOT_FOUND" });
});

test("the company's list leaves out a private chat and names the card a question was for", async (t) => {
  const { read, card, ada, bora } = await setup(t);
  const { talks } = await read([ada, bora]);
  assert.deepEqual(
    talks.map(({ message, state, card: of }) => [message, state, of?.id ?? null]).toSorted(),
    [
      ["c1?", "answered", card],
      ["r1?", "waiting", null],
    ],
  );
  assert.deepEqual((await read([bora])).talks, []);
});

test("what another person's look tried to ask stays out of the company's list", async (t) => {
  const { read, db, ada, bora } = await setup(t);
  await db.insert(personalLook).values({ userId: "mert", botId: ada, routineId: "look-1" });
  const { talks } = await read([ada, bora]);
  assert.deepEqual(
    talks.map(({ message }) => message),
    ["c1?"],
  );
});
