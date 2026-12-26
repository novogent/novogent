import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { personalLook } from "@novogent/db/schema/routine-help";
import { createTestDatabase } from "@novogent/db/testing";

import { actionArgs } from "./actions";
import { RepeatDesk } from "./repeats";

const BOT = "b~11111111111111111111111111111111";
const HOUR = 60 * 60 * 1000;

function refused(turn: string, run: { kind: "routine" | "card"; id: string } | null = null) {
  return actionArgs.parse({
    actions: [
      {
        tool: "web_extract",
        outcome: "blocked",
        summary: "url: https://example.test",
        duration_ms: 1,
        at: 1,
        session: run ? `run-${turn}` : "chat-1",
        unattended: run !== null,
        repeat: { tries: 5, turn, run },
      },
    ],
  }).actions;
}

async function setup(t: TestContext) {
  const store = createTestDatabase();
  t.after(() => store.close());
  let now = 1_800_000_000_000;
  const desk = new RepeatDesk(store.db, () => now);
  const read = (own: readonly string[], rights: readonly string[] = ["assign", "message"]) =>
    desk.list(
      { person: null, sees: () => true, may: (_bot, right) => rights.includes(right) },
      async ({ workId }) => ({ id: workId, name: "Price check", review: null, state: "open" }),
      async (_bot, sessions) => new Set([...sessions].filter((id) => own.includes(id))),
      async () => null,
    );
  return { db: store.db, desk, read, later: (ms: number) => (now += ms) };
}

test("a chat shows the first refusal once and brings a person in only when it happens again", async (t) => {
  const { desk, read } = await setup(t);
  assert.deepEqual(await desk.note(BOT, refused("t1")), [5]);
  assert.deepEqual(await read(["chat-1"]), []);
  assert.deepEqual(await desk.note(BOT, refused("t1")), [null]);
  const [item] = await read(["chat-1"]);
  assert.deepEqual([item?.tries, item?.refusals, item?.work], [5, 2, null]);
  assert.deepEqual(await read([]), [], "nobody else reads what a private chat was about");
  await desk.close(BOT, "t1");
  assert.deepEqual(await read(["chat-1"]), []);
});

test("a routine's repeat is one item for whoever gives the Bot work, and not again within the hour", async (t) => {
  const { db, desk, read, later } = await setup(t);
  const run = { kind: "routine", id: "r1" } as const;
  await desk.note(BOT, refused("t1", run));
  await desk.note(BOT, refused("t1", run));
  later(HOUR / 2);
  await desk.note(BOT, refused("t2", run));
  const items = await read([]);
  assert.deepEqual(
    items.map(({ turn, work }) => [turn, work?.name]),
    [["t1", "Price check"]],
  );
  assert.deepEqual(await read([], []), []);
  await db.insert(user).values({ id: "ece", name: "Ece", email: "ece@example.test" });
  await db.insert(personalLook).values({ userId: "ece", botId: BOT, routineId: "r1" });
  assert.deepEqual(await read([]), [], "another person's look is theirs alone");
});
