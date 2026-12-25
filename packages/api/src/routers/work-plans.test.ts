import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { boardRoute } from "@novogent/db/schema/goals";
import { workPlan } from "@novogent/db/schema/work-plans";
import { call, ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";

import { ToolRefusal } from "../company/desk";
import {
  assignCall,
  assignParts,
  createPlan,
  followPlans,
  hasStopped,
  partState,
  planArgs,
  planNote,
} from "../company/work-plans";
import { planBoard } from "../company/plan-board.fixtures";
import { heldByPlan } from "../company/plan-marks";
import { readPlanMark } from "../company/decision-mark";
import { appRouter } from "./index";

const PART = { title: "Collect", body: "The numbers." };

async function handedOver(t: TestContext) {
  const board = await planBoard(t);
  const { bot, source } = board;
  const mert = await board.person("mert", ["default", "ada", "bora", "can"]);
  const giver = mert.context.session?.user.id ?? null;
  const args = planArgs.parse({
    title: "Friday report",
    parts: [
      { ...PART, assignee: bot("ada") },
      { ...PART, title: "Draw", assignee: bot("bora") },
      { ...PART, title: "Send", assignee: bot("can"), after: [1, 2] },
    ],
  });
  const place = { turn: "s:1", topic: null };
  const made = await assignParts(source, bot("default"), args, giver, place);
  assert.equal(
    (await assignParts(source, bot("default"), args, giver, place)).plan_id,
    made.plan_id,
  );
  assert.equal(board.rows.length, 3);
  const cardId = (made.cards as { card_id: string }[])[0]!.card_id;
  return { ...board, mert, cardId };
}

test("a failed part holds up only those after it, and Resume runs that one alone", async (t) => {
  const { cardId, rows, mert, finish, fail } = await handedOver(t);
  assert.deepEqual(
    rows.map(({ status }) => status),
    ["ready", "ready", "todo"],
  );
  finish("t-1", "42 boxes");
  fail("t-2", "No file");
  const plan = await call(appRouter.workPlans.ofCard, { cardId }, mert);
  assert.deepEqual(
    plan?.parts.map(({ number, state, after, result }) => [number, state, after, result]),
    [
      [1, "done", [], "42 boxes"],
      [2, "failed", [], "No file"],
      [3, "later", [1, 2], null],
    ],
  );
  const { changed, left } = await call(appRouter.workPlans.resume, { id: plan!.id }, mert);
  assert.deepEqual([changed, left], [1, 0]);
  assert.deepEqual(
    rows.map(({ status }) => status),
    ["done", "ready", "todo"],
  );
});

test("Stop holds the open parts, and a person who sees none of them is refused", async (t) => {
  const { cardId, rows, mert, person, finish } = await handedOver(t);
  const olga = await person("olga", []);
  finish("t-1", "42 boxes");
  const plan = await call(appRouter.workPlans.ofCard, { cardId }, mert);
  await assert.rejects(
    call(appRouter.workPlans.stop, { id: plan!.id }, olga),
    (error: unknown) => error instanceof ORPCError && error.code === "NOT_FOUND",
  );
  const stopped = await call(appRouter.workPlans.stop, { id: plan!.id }, mert);
  assert.deepEqual(
    stopped.plan.parts.map(({ state }) => state),
    ["done", "held", "held"],
  );
  await call(appRouter.workPlans.resume, { id: plan!.id }, mert);
  assert.deepEqual(
    rows.map(({ status }) => status),
    ["done", "ready", "todo"],
  );
});

test("a stopped plan holds its cards until Resume, or until a person moves one", async (t) => {
  const { cardId, mert, source } = await handedOver(t);
  const [route] = await source.db.select().from(boardRoute).where(eq(boardRoute.id, cardId));
  assert.ok(route);
  const at = { installationId: route.installationId, cardId: route.cardId };
  assert.equal(await heldByPlan(source.db, at), false);
  const plan = await call(appRouter.workPlans.ofCard, { cardId }, mert);
  await call(appRouter.workPlans.stop, { id: plan!.id }, mert);
  assert.equal(await heldByPlan(source.db, at), true);
  await call(appRouter.board.move, { id: cardId, to: "ready" }, mert);
  assert.equal(await heldByPlan(source.db, at), false);
});

test("a part on the Bot that hands over, or after a later part, is refused", async (t) => {
  const { bot, source, rows } = await planBoard(t);
  const parts = [
    { ...PART, assignee: bot("ada") },
    { ...PART, assignee: bot("bora"), after: [1] },
  ];
  await assert.rejects(
    assignParts(source, bot("ada"), planArgs.parse({ title: "x", parts }), null, {
      turn: null,
      topic: null,
    }),
    ToolRefusal,
  );
  assert.equal(rows.length, 0);
  const wrong = assignCall.safeParse({ title: "x", parts: parts.toReversed() });
  assert.deepEqual(wrong.error?.issues[0]?.path, ["parts", 0, "after"]);
});

test("the end is one message with a line for each part, once nothing moves", () => {
  const at = (
    number: number,
    state: Parameters<typeof hasStopped>[0][number]["state"],
    after: number[] = [],
  ) => ({
    number,
    state,
    after,
    until: null,
    waitsOutside: false,
  });
  assert.equal(hasStopped([at(1, "done"), at(2, "failed"), at(3, "later", [1, 2])]), true);
  assert.equal(hasStopped([at(1, "failed"), at(2, "running"), at(3, "later", [1])]), false);
  // Its earlier part is done, so the dispatcher takes it next.
  assert.equal(hasStopped([at(1, "done"), at(2, "later", [1])]), false);
  const note = planNote({ id: "plan-1", title: "Friday report" }, [
    { number: 1, title: "Collect", bot: "Ada", card: "c1", state: "done", result: "42" },
    { number: 2, title: "Draw", bot: "Bora", card: "c2", state: "failed", result: "No file" },
    { number: 3, title: "Send", bot: "Can", card: "c3", state: "later", result: null },
  ]);
  assert.deepEqual(readPlanMark(note), {
    id: "plan-1",
    title: "Friday report",
    done: 1,
    total: 3,
  });
  assert.equal(note.match(/^\d\. /gm)?.length, 3);
});

test("a part that fails a second time is looked at as a new end", async (t) => {
  const { bot, source, db, rows, fail } = await planBoard(t);
  const part = { title: "Collect", body: "", after: [], goalMode: false };
  // Nobody stands behind it, so its end is kept without a message.
  const { id } = await createPlan(
    source,
    {
      title: "x",
      giver: { botId: bot("ada"), topic: null },
      parts: [{ ...part, botId: bot("bora") }],
    },
    null,
  );
  const look = followPlans(source, (line) => assert.fail(line));
  const told = async (minute: number) => {
    await look(minute * 60_000);
    return (await db.select().from(workPlan).where(eq(workPlan.id, id)))[0]?.told ?? null;
  };
  fail("t-1", "No file");
  const first = await told(1);
  assert.equal(first?.length, 1);
  rows[0]!.status = "running";
  assert.equal(await told(2), null);
  fail("t-1", "No file");
  assert.deepEqual(await told(3), first);
});

test("a chat's step finds the plan of its own moment among those of one title", async (t) => {
  const { bot, source, db, person } = await planBoard(t);
  const mert = await person("mert", ["ada", "bora"]);
  const part = { title: "Collect", body: "", after: [], goalMode: false, botId: bot("bora") };
  const plan = (at: number) =>
    createPlan(
      source,
      { title: "Weekly", giver: { botId: bot("ada"), topic: null }, parts: [part] },
      null,
    ).then(async ({ id }) => {
      await db
        .update(workPlan)
        .set({ createdAt: new Date(at) })
        .where(eq(workPlan.id, id));
      return id;
    });
  const [first, second] = [await plan(1_000_000), await plan(9_000_000)];
  const input = { botId: bot("ada"), title: "Weekly" };
  const found = (at?: number) =>
    call(appRouter.workPlans.ofStep, at === undefined ? input : { ...input, at }, mert);
  assert.equal((await found(1_000_500))?.id, first);
  assert.equal((await found())?.id, second);
});

test("a date a person gave a held part takes it out of the hold", () => {
  const card = { status: "scheduled", completedAt: null, waiting: null } as const;
  assert.equal(partState({ ...card, until: null }, { until: null }), "held");
  assert.equal(partState({ ...card, until: 5 }, { until: null }), "putOff");
});
