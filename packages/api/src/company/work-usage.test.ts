import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Database } from "@novogent/db";
import { boardRoute, workLink } from "@novogent/db/schema/goals";
import { botBinding, hermesInstallation } from "@novogent/db/schema/installations";
import { workHour } from "@novogent/db/schema/limits";
import { workUsage as record } from "@novogent/db/schema/work-usage";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesApiError, HermesHub } from "@novogent/hermes";
import type { z } from "zod";

import { testAccess, testConversation, testPerson } from "../access/access.fixtures";
import type { UsageHistory, UsageLine } from "../schemas/budget";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { usageByWork, workCost } from "./work-cost";
import { refreshWorkUsage, unreadWork } from "./work-usage";

const DAY = 86_400_000;

/** One session as the plugin lists it: a dollar amount, and the work it was for. */
function session(id: string, cost: number, over: Record<string, unknown> = {}, at = Date.now()) {
  return {
    id,
    root: id,
    source: "tui",
    title: "A topic",
    messaging: false,
    routine: null,
    card: null,
    helper: false,
    started: at / 1000 - 60,
    ended: at / 1000 - 30,
    active: at / 1000 - 30,
    used: [
      {
        model: "big",
        provider: "openrouter",
        calls: 1,
        input: 100,
        output: 10,
        cache_read: 0,
        cache_write: 0,
        reasoning: 0,
        estimated: cost,
        actual: null,
        status: cost > 0 ? "estimated" : "included",
      },
    ],
    ...over,
  };
}
type Listed = ReturnType<typeof session>;

async function fixture(t: TestContext) {
  const store = createTestDatabase();
  t.after(() => store.close());
  const hub = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
  t.after(() => hub.close());
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  // A card from before its Bot was bound counts as nobody's, and the cards here are older than the test.
  await store.db.update(botBinding).set({ boundAt: new Date(0) });
  const state = {
    sessions: [] as Listed[],
    asked: [] as number[],
    down: false,
    /** The one card on the board, as Hermes details it. */
    card: null as unknown,
  };
  hub.api.request = async <T>(
    _method: string,
    path: string,
    request: { body?: unknown; schema: z.ZodType<T> },
  ): Promise<T> => {
    if (path === "/api/plugins/kanban/tasks/t-1" && state.card)
      return request.schema.parse(state.card);
    if (path === "/api/sessions/telegram") return request.schema.parse({ id: "telegram" });
    if (path !== "/api/plugins/novogent/usage/work" || state.down)
      throw new HermesApiError("not here", 404);
    const { profile, since } = request.body as { profile: string; since: number };
    if (profile === "ada") state.asked.push(since);
    const sessions =
      profile === "ada" ? state.sessions.filter(({ active }) => active >= since) : [];
    return request.schema.parse({ sessions, more: false });
  };
  const ada = botIdOf(hub, "ada");
  assert.ok(ada);
  return { db: store.db, hub, state, ada, source: { db: store.db, hermes: async () => hub } };
}

const line = (cost: number, calls: number): UsageLine => ({
  cost,
  tokens: { input: calls * 100, output: calls * 10, cacheRead: 0, reasoning: 0 },
  calls,
});

const dayOf = (at: number) => {
  const date = new Date(at);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** What Hermes's own analytics count for ada alone. */
const history = (botId: string, all: UsageLine): UsageHistory => ({
  days: 30,
  total: all,
  byDay: [{ day: dayOf(Date.now() - 60_000), ...all }],
  byService: [],
  byModel: [],
  byBot: [{ botId, ...all }],
  memory: line(0, 0),
  apps: line(0, 0),
  unpriced: false,
  missing: [],
});

const rows = (db: Database) => db.select().from(record);

test("an hour counts what was read and written new, never the text read again from the cache", async (t) => {
  const { db, state, source } = await fixture(t);
  const now = Date.now();
  const at = (input: number, cacheRead: number, cacheWrite: number) => {
    const made = session("run", 0, { source: "cron", routine: "weekly" });
    const used = made.used.map((row) => ({
      ...row,
      input,
      cache_read: cacheRead,
      cache_write: cacheWrite,
    }));
    return { ...made, used };
  };
  const tokens = async () =>
    (await db.select().from(workHour)).reduce((sum, row) => sum + row.tokens, 0);
  state.sessions = [at(100, 5000, 20)];
  await refreshWorkUsage(source, undefined, { now });
  assert.equal(await tokens(), 130);
  state.sessions = [at(150, 9000, 20)];
  await refreshWorkUsage(source, undefined, { now: now + 60_000 });
  assert.equal(await tokens(), 180);
  assert.deepEqual(unreadWork(db), []);
  state.down = true;
  await refreshWorkUsage(source, undefined, { now: now + 120_000 });
  assert.equal(await tokens(), 180, "a figure that cannot be read changes nothing");
  assert.ok(unreadWork(db).length > 0);
});

test("the record keeps one row for each session, follows its counters and outlives a lost link", async (t) => {
  const { db, state, source } = await fixture(t);
  const now = Date.now();
  state.sessions = [session("run", 1, { source: "cron", routine: "weekly" })];
  await refreshWorkUsage(source, undefined, { now });
  assert.deepEqual(
    (await rows(db)).map(({ kind, workId, cost }) => ({ kind, workId, cost })),
    [{ kind: "routine", workId: "weekly", cost: 1 }],
  );

  state.sessions = [session("run", 3, { source: "cron", routine: "weekly" })];
  await refreshWorkUsage(source, undefined, { now: now + 1000 });
  assert.equal((await rows(db))[0]?.cost, 1, "pages opened together share one reading");
  await refreshWorkUsage(source, undefined, { now: now + 60_000 });
  assert.deepEqual(
    (await rows(db)).map(({ cost }) => cost),
    [3],
    "a session read again replaces its row",
  );
  assert.ok((state.asked.at(-1) ?? 0) > (state.asked[0] ?? 0), "only what moved is read again");

  state.down = true;
  await refreshWorkUsage(source, undefined, { now: now + 120_000 });
  assert.equal((await rows(db)).length, 1);
});

test("a routine costs what its runs did, helpers included, and only for whoever may set its Bot work", async (t) => {
  const { state, source, ada } = await fixture(t);
  const routine = { source: "cron", routine: "weekly" };
  state.sessions = [
    session("run-1", 1, routine),
    session("helper", 0.5, { ...routine, root: "run-1", source: "subagent", helper: true }),
    session("run-2", 0, routine),
    session("old", 9, routine, Date.now() - 40 * DAY),
  ];
  const cost = await workCost(
    { ...source, access: testAccess([ada]) },
    { kind: "routine", botId: ada, id: "weekly" },
  );
  assert.equal(cost.total.cost, 1.5);
  assert.equal(cost.helpers.cost, 0.5);
  assert.equal(cost.runs, 2);
  assert.equal(cost.total.included, true, "a run on a plan is not shown as free");
  const each = new Map(cost.latest.map((run) => [run.id, run.cost]));
  assert.deepEqual([each.get("run-1"), each.get("run-2"), each.get("old")], [1.5, 0, 9]);
  await assert.rejects(
    workCost({ ...source, access: testAccess() }, { kind: "routine", botId: ada, id: "weekly" }),
  );
});

test("a card says its cost and its time at work and waiting, and its project the sum of its cards", async (t) => {
  const { db, state, source, ada } = await fixture(t);
  const created = Math.floor(Date.now() / 1000) - 1000;
  state.card = {
    task: {
      id: "t-1",
      title: "Write",
      assignee: "ada",
      status: "done",
      created_at: created,
      completed_at: created + 900,
    },
    comments: [],
    events: [],
    links: { parents: [], children: [] },
    link_tasks: [],
    attachments: [],
    runs: [
      { started_at: created + 100, ended_at: created + 400 },
      { started_at: created + 700, ended_at: created + 900 },
    ],
  };
  const card = { source: "kanban", card: "t-1" };
  state.sessions = [
    session("first", 0.5, card),
    session("again", 0.25, card),
    session("elsewhere", 7, { source: "kanban", card: "t-2" }),
  ];
  await db.insert(workLink).values({
    cardId: "t-1",
    projectId: "project_1",
    title: "Write",
    assignee: ada,
    assignedBy: ada,
  });
  const reader = { ...source, access: testAccess([ada]) };
  const cost = await workCost(reader, { kind: "card", id: "t-1" });
  assert.equal(cost.total.cost, 0.75);
  assert.deepEqual(cost.time, { worked: 500_000, waited: 400_000 });
  const project = await workCost(reader, { kind: "project", id: "project_1" });
  assert.equal(project.total.cost, 0.75);

  const stranger = { ...source, access: testAccess() };
  await assert.rejects(workCost(stranger, { kind: "card", id: "t-1" }));
  const nothing = await workCost(stranger, { kind: "project", id: "project_1" });
  assert.equal(nothing.total.cost, 0, "a project sums only the cards its reader may see");
});

test("a card two Bots worked on is one piece of work, under the one id the company knows it by", async (t) => {
  const { db, state, source, ada } = await fixture(t);
  const [home] = await db.select().from(hermesInstallation);
  assert.ok(home);
  // Handed over once: it lay on the board as t-0 and lies there as t-1.
  await db.insert(boardRoute).values({
    id: "t-0",
    installationId: home.id,
    cardId: "t-1",
    previous: [{ installationId: home.id, cardId: "t-0" }],
  });
  state.card = {
    task: { id: "t-1", title: "Write", assignee: "ada", status: "done", created_at: 1 },
    comments: [],
    events: [],
    links: { parents: [], children: [] },
    link_tasks: [],
  };
  state.sessions = [
    session("before", 1, { source: "kanban", card: "t-0" }),
    session("after", 2, { source: "kanban", card: "t-1" }),
  ];
  await refreshWorkUsage(source);
  const usage = await usageByWork(
    { ...source, access: testAccess([ada]) },
    history(ada, line(3, 2)),
  );
  assert.deepEqual(
    usage.top.map(({ id, name, state: open, cost }) => ({ id, name, open, cost })),
    [{ id: "t-0", name: "Write", open: "open", cost: 3 }],
  );
  assert.equal((await db.select().from(boardRoute)).length, 1, "naming a card makes no second one");
});

test("for the only person here a messaging chat is private, and a deleted topic is gone", async (t) => {
  const { db, hub, state, source, ada } = await fixture(t);
  await testPerson(db, "tester", { on: [ada] });
  hub.bot("ada").listTopics = async () => [];
  state.sessions = [
    session("telegram", 2, { source: "telegram", title: null, messaging: true }),
    session("deleted", 1),
  ];
  await refreshWorkUsage(source);
  const usage = await usageByWork(
    { ...source, access: testAccess([ada]) },
    history(ada, line(3, 2)),
  );
  assert.deepEqual(
    usage.top.map(({ state: open }) => open),
    ["private", "gone"],
  );
});

test("the kinds add up to Hermes's total, and another person's chat has a sum without a name", async (t) => {
  const { db, state, source, ada } = await fixture(t);
  await testPerson(db, "tester", { on: [ada] });
  await testPerson(db, "other", { on: [ada] });
  await testConversation(db, "tester", ada, "mine", true);
  await testConversation(db, "other", ada, "theirs", true);
  state.sessions = [
    session("theirs", 4, { title: "Private chat 0123456789abcdef" }),
    session("mine", 2, { title: "Private chat fedcba9876543210" }),
    session("hidden", 1, { source: "api_server" }),
  ];
  await refreshWorkUsage(source);
  // Hermes counts one dollar more than any session on record.
  const usage = await usageByWork(
    { ...source, access: testAccess([ada]) },
    history(ada, line(8, 4)),
  );
  const sums = usage.byKind.reduce((sum, { cost }) => sum + cost, 0);
  assert.equal(sums, usage.total.cost);
  assert.equal(usage.byKind.find(({ kind }) => kind === "other")?.cost, 2, "never spread");
  assert.equal(usage.deleted, 0);
  assert.deepEqual(
    usage.top.map(({ cost, state: open, id, name }) => ({ cost, open, id, name })),
    [
      { cost: 4, open: "private", id: null, name: null },
      { cost: 2, open: "open", id: null, name: null },
    ],
  );
  assert.equal(usage.causes[0]?.work.cost, 4, "half of the day's cost names its cause");

  const mine = await workCost(
    { ...source, access: testAccess([ada]) },
    { kind: "chat", botId: ada, topic: null },
  );
  assert.equal(mine.total.cost, 2, "a chat's cost is its own person's alone");

  const small = await usageByWork(
    { ...source, access: testAccess([ada]) },
    history(ada, line(20, 9)),
  );
  assert.deepEqual(small.causes, [], "a fifth of the day is no cause");
});
