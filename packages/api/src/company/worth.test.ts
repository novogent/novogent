import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { routineWatch } from "@novogent/db/schema/waiting";
import { workUsage } from "@novogent/db/schema/work-usage";
import { createTestDatabase } from "@novogent/db/testing";

import type { Routine } from "../schemas/routines";
import { beginOpenings, leaveWorth, noteOpening, setWorth, worthALook } from "./worth";

const BOT = "b~11111111111111111111111111111111";
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 5, 1, 9);

const routine = (id: string): Routine => ({
  id,
  botId: BOT,
  name: `Routine ${id}`,
  instruction: "Look for changes",
  schedule: { kind: "every", minutes: 60 },
  scheduleText: "every 60m",
  timezone: null,
  status: "on",
  running: false,
  nextRunAt: NOW + 1,
  lastRun: null,
  failing: null,
  delivery: { chat: false, channels: [] },
  result: "card",
  reportsTo: null,
  report: null,
  check: null,
  watch: null,
  ifMissed: "run",
  remembers: false,
  startsFrom: null,
  onlyAfterChanges: false,
  createdAt: null,
  review: null,
  model: null,
  thinking: "auto",
});

async function setup(t: TestContext) {
  const { db, close } = createTestDatabase();
  t.after(close);
  const ran = (id: string, daysAgo: readonly number[], kind: "routine" | "chat" = "routine") =>
    db.insert(workUsage).values(
      daysAgo.map((days) => {
        const at = new Date(NOW - days * DAY);
        const root = `${id}-${days}`;
        return {
          botId: BOT,
          sessionId: root,
          kind,
          workId: id,
          root,
          helper: false,
          startedAt: at,
          endedAt: at,
          activeAt: at,
          model: "m",
          service: "s",
          cost: 0.5,
          calls: 1,
          inputTokens: 10,
          outputTokens: 1,
          cacheReadTokens: 0,
          reasoningTokens: 0,
          included: false,
          unpriced: false,
        };
      }),
    );
  const look = (ids: readonly string[], now = NOW) =>
    worthALook(db, { routines: ids.map(routine), reviewBot: null }, now);
  return { db, ran, look };
}

test("a routine that finds nothing for long appears with its cost, until it is left alone or needed", async (t) => {
  const { db, ran, look } = await setup(t);
  await ran("r1", [3, 2, 1]);
  await ran("Bot Chat", [1], "chat");
  await db.insert(routineWatch).values({
    botId: BOT,
    routineId: "r1",
    quiet: 20,
    quietSince: new Date(NOW - 2.5 * DAY),
  });
  const [item] = await look(["r1"]);
  assert.deepEqual([item?.kind, item?.count, item?.cost.cost], ["quiet", 20, 1]);
  await leaveWorth(db, { id: item?.id ?? "", leave: true }, NOW);
  assert.deepEqual(await look(["r1"]), []);
  assert.equal((await look(["r1"], NOW + 31 * DAY)).length, 1);
  await setWorth(db, { botId: BOT, routineId: "r1", needed: true });
  assert.deepEqual(await look(["r1"], NOW + 31 * DAY), []);
});

test("a Bot nobody wrote to appears once, with the routines a pause would stop", async (t) => {
  const { db, ran, look } = await setup(t);
  await ran("r1", [40, 1]);
  const [item, ...rest] = await look(["r1"]);
  assert.deepEqual([item?.kind, item?.pauses, rest], ["unusedBot", ["r1"], []]);
  await noteOpening(db, BOT, { routineId: "r1", runId: "r1-1" }, NOW);
  assert.deepEqual(await look(["r1"]), [], "somebody read what it brought");
});

test("unread results count only once openings were recorded for the whole time", async (t) => {
  const { db, ran, look } = await setup(t);
  // The last three runs and the chat lie ahead of `NOW` and within the 30 days before `later`.
  await ran("r1", [40, -20, -21, -22]);
  await ran("Bot Chat", [-25], "chat");
  await beginOpenings(db, NOW - DAY);
  assert.deepEqual(await look(["r1"]), []);
  const later = NOW + 29 * DAY;
  assert.deepEqual(
    (await look(["r1"], later)).map(({ kind, count }) => [kind, count]),
    [["unopened", 3]],
  );
  await noteOpening(db, BOT, null, later);
  assert.deepEqual(await look(["r1"], later), [], "reading the Bot's chat is reading its results");
});
