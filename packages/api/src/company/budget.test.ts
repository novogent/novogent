import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { budgetEvent } from "@novogent/db/schema/budget";
import { decision } from "@novogent/db/schema/company";
import { orgMember } from "@novogent/db/schema/organization";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { asc, eq, sql } from "drizzle-orm";

import { recordModelUsage } from "../memory/model";
import { listAudit, undoChange } from "./audit";
import { setBudgetInputSchema } from "../schemas/budget";
import { BudgetDesk, type BudgetHermes } from "./budget";
import type { BotPlan } from "./budget-actions";
import { changePolicy, readPolicy } from "./policy";
import type { OperatingPolicy } from "../schemas/company";
import type { Actor } from "@novogent/db/audit";

let store: TestDatabase;
beforeEach(async () => {
  store = createTestDatabase();
  await store.db.insert(user).values({ id: "u1", name: "Deniz", email: "deniz@example.test" });
});
afterEach(() => store.close());

const owner: Actor = { kind: "person", id: "u1" };
const MAIN_ID = `b~${"d".repeat(32)}`;
const ADA_ID = `b~${"a".repeat(32)}`;
const BORA_ID = `b~${"b".repeat(32)}`;
const company = { botId: null, team: null };
const bot = (botId: string) => ({ botId, team: null });
const DAY = "2026-12-03";

/** The company's Hermes as the budget desk reaches it, keeping what each call did. */
function fakeHermes(bots = [MAIN_ID, ADA_ID, BORA_ID]) {
  const spend = new Map<string, number>(bots.map((id) => [id, 0]));
  const free = new Map<string, number>(bots.map((id) => [id, 0]));
  const auxiliary = new Map<string, number>(bots.map((id) => [id, 0]));
  const stopped = new Map<string, string>();
  const routines = new Map<string, Map<string, boolean>>(
    bots.map((id) => [id, new Map([[`${id}-daily`, true]])]),
  );
  /** The routines whose time passed, with the time; a routine left out goes on at its next one. */
  const due = new Map<string, number>();
  const cards = new Map<string, { assignee: string; status: string }>([
    ["card-1", { assignee: ADA_ID, status: "ready" }],
    ["card-2", { assignee: ADA_ID, status: "running" }],
    ["card-3", { assignee: BORA_ID, status: "todo" }],
  ]);
  const ended: string[] = [];
  const plans = new Map<string, BotPlan>();
  const pause: { held: { since: string | null; by: string | null } | null } = { held: null };
  const hermes: BudgetHermes = {
    connection: async (botId) => ({ home: stopped, binding: botId }),
    bots: async () => bots,
    usage: async (botId) => ({
      byDay: { [DAY]: spend.get(botId) ?? 0 },
      byModel: { "novogent-fake": spend.get(botId) ?? 0 },
      unpriced: Object.fromEntries(
        (free.get(botId) ?? 0) > 0
          ? [["openai-codex", { "gpt-5.6-terra": free.get(botId) ?? 0 }]]
          : [],
      ),
      auxiliary: auxiliary.get(botId) ?? 0,
    }),
    plan: async (botId) => plans.get(botId) ?? null,
    stop: async (botId, reason) => {
      stopped.set(botId, reason);
      // The main profile's home is the root every Bot shares, so it gets no sentinel.
      return { sentinel: botId !== MAIN_ID };
    },
    resume: async (botId) => {
      stopped.delete(botId);
    },
    endWork: async (botId) => {
      ended.push(botId);
      // Hermes's reclaim ends a card's worker and puts the card back in `ready`.
      for (const card of cards.values())
        if (card.assignee === botId && card.status === "running") card.status = "ready";
    },
    waitingCards: async (botId) =>
      [...cards]
        .filter(([, card]) => card.assignee === botId && ["todo", "ready"].includes(card.status))
        .map(([id]) => id),
    park: async (_botId, cardId) => {
      const card = cards.get(cardId);
      if (!card) return false;
      card.status = "scheduled";
      return true;
    },
    release: async (_botId, cardId) => {
      const card = cards.get(cardId);
      if (card?.status === "scheduled") card.status = "ready";
    },
    enabledRoutines: async (botId) =>
      [...(routines.get(botId) ?? [])].filter(([, on]) => on).map(([id]) => id),
    setRoutine: async (botId, id, enabled) => {
      routines.get(botId)?.set(id, enabled);
    },
    missed: async (botId, held) =>
      [...(routines.get(botId) ?? [])].flatMap(([id, on]) => {
        const dueAt = due.get(id);
        return dueAt !== undefined && (on || held.includes(id)) ? [{ id, name: id, dueAt }] : [];
      }),
    leaveOut: async (_botId, id) => {
      due.delete(id);
    },
    botName: async (botId) => (botId === ADA_ID ? "ADA" : null),
    pauses: async (desired) => {
      if (pause.held?.by === null) return ["independent"];
      if (desired === true)
        pause.held = { since: new Date(december(3)).toISOString(), by: "company" };
      if (desired === false) pause.held = null;
      return [pause.held ? "paused" : "running"];
    },
  };
  return { hermes, spend, free, auxiliary, stopped, routines, due, cards, ended, pause, plans };
}

type Told = { botId: string; event: string; spentCents: number; limitCents: number };

function deskFor(fake: ReturnType<typeof fakeHermes>, now: { at: number }) {
  const told: Told[] = [];
  const teams: string[] = [];
  const desk = new BudgetDesk(store.db, async () => fake.hermes, {
    now: () => now.at,
    log: (line) => {
      throw new Error(line);
    },
    tell: async ({ botId, team, teamName, event, spentCents, limitCents }) => {
      told.push({ botId, event, spentCents, limitCents });
      if (team) teams.push(`${event} ${team} ${teamName}`);
    },
  });
  return { desk, told, teams };
}

const december = (day: number, hour = 12) => new Date(2026, 11, day, hour).getTime();

test("a Bot's budget tells people once at its warning share, then stops the Bot at its limit", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk, told } = deskFor(fake, now);
  await desk.check();
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 100, warnPercent: 80 });

  fake.spend.set(ADA_ID, 0.85);
  now.at += 60_000;
  await desk.check();
  now.at += 60_000;
  await desk.check();
  assert.deepEqual(told, [{ botId: ADA_ID, event: "warned", spentCents: 85, limitCents: 100 }]);
  assert.equal(fake.stopped.size, 0);

  fake.spend.set(ADA_ID, 1.02);
  now.at += 60_000;
  await desk.check();
  assert.deepEqual(told.at(-1), {
    botId: ADA_ID,
    event: "stopped",
    spentCents: 102,
    limitCents: 100,
  });
  assert.match(fake.stopped.get(ADA_ID) ?? "", /\$1\.02 of its \$1\.00 budget for 2026-12/);
  // Hermes's sentinel holds ada's routines, so they are left as they were; its running work ends
  // and its waiting card parks, with the card whose worker was ended.
  assert.equal(fake.routines.get(ADA_ID)?.get(`${ADA_ID}-daily`), true);
  assert.equal(fake.cards.get("card-1")?.status, "scheduled");
  assert.equal(fake.cards.get("card-2")?.status, "scheduled");
  assert.deepEqual(fake.ended, [ADA_ID]);
  assert.equal(fake.stopped.has(BORA_ID), false);

  const state = await desk.state();
  assert.equal(state.bots.find((bot) => bot.botId === ADA_ID)?.stoppedBy, "bot");
  assert.deepEqual(state.bots.find((bot) => bot.botId === ADA_ID)?.byModel, [
    { model: "novogent-fake", spent: 1.02 },
  ]);
  assert.deepEqual(state.warned, [{ botId: ADA_ID, team: null }]);
  assert.equal(await desk.stoppedBy(ADA_ID), "bot");
  assert.equal(await desk.stoppedBy(BORA_ID), null);
});

test("people ask for a stopped Bot in one item, which goes with the routines it missed once it works", async () => {
  await store.db.insert(user).values({ id: "u2", name: "Ela", email: "ela@example.test" });
  const deniz = { id: "u1", name: "Deniz" };
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk } = deskFor(fake, now);
  assert.equal(await desk.askOwner(deniz, ADA_ID), false, "nothing holds the Bot");
  fake.spend.set(ADA_ID, 2);
  await desk.check();
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 100, warnPercent: 80 });
  // No notifier runs here, which the desk reports; the wish is kept all the same.
  const quiet = new BudgetDesk(store.db, async () => fake.hermes, { now: () => now.at });
  assert.equal(await quiet.askOwner(deniz, ADA_ID), true);
  now.at += 1000;
  assert.equal(await quiet.askOwner({ id: "u2", name: "Ela" }, ADA_ID), true);
  const [plea, ...more] = await desk.pleas();
  assert.equal(more.length, 0);
  assert.deepEqual([plea?.botId, plea?.people.map(({ name }) => name)], [ADA_ID, ["Deniz", "Ela"]]);

  fake.due.set(`${ADA_ID}-daily`, now.at);
  assert.deepEqual(await desk.missed(), []);
  await desk.resume(owner, ADA_ID);
  assert.deepEqual(await desk.pleas(), []);
  assert.equal(fake.due.size, 0, "Hermes has no run left to make up for");
  assert.deepEqual(await desk.missed(), [
    {
      botId: ADA_ID,
      routines: [{ id: `${ADA_ID}-daily`, name: `${ADA_ID}-daily`, dueAt: now.at }],
    },
  ]);
  assert.equal(await desk.leaveMissed(ADA_ID, `${ADA_ID}-daily`), true);
  assert.deepEqual(await desk.missed(), []);
});

test("the workspace's pause lists what every Bot missed once it ends", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk } = deskFor(fake, now);
  // This company's own pause, which the fake tells from one placed outside it.
  await desk.pauseAll(owner);
  fake.due.set(`${BORA_ID}-daily`, now.at);
  assert.deepEqual(await desk.missed(), []);
  await desk.resumeAll(owner);
  assert.deepEqual(
    (await desk.missed()).map(({ botId }) => botId),
    [BORA_ID],
  );
  assert.equal(fake.due.size, 0);
});

async function keepBack(planReserve: OperatingPolicy["planReserve"]) {
  const { policy, updatedAt } = await readPolicy(store.db);
  await changePolicy(store.db, owner, { ...policy, planReserve }, updatedAt?.getTime() ?? null);
}

test("a Bot stops when its subscription is down to the reserve and runs again once it renews", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk, told } = deskFor(fake, now);
  const resetsAt = december(5);
  const plan = { service: "openai-codex", name: "ChatGPT", left: 20, resetsAt };
  fake.plans.set(ADA_ID, plan);
  fake.plans.set(BORA_ID, {
    service: "openrouter",
    name: "OpenRouter",
    left: null,
    resetsAt: null,
  });
  await desk.check();
  assert.equal(fake.stopped.size, 0, "the policy keeps nothing back");

  await keepBack(25);
  await desk.check();
  assert.match(fake.stopped.get(ADA_ID) ?? "", /ChatGPT subscription has 20% left.*keeps 25% back/);
  assert.equal(fake.stopped.size, 1, "a service with no plan stops no Bot");
  assert.equal(await desk.stoppedBy(ADA_ID), "plan");
  assert.equal(fake.cards.get("card-1")?.status, "scheduled");
  assert.deepEqual((await desk.state()).bots.find((bot) => bot.botId === ADA_ID)?.stopPlan, {
    name: "ChatGPT",
    left: 20,
    keep: 25,
    resetsAt,
  });
  assert.equal(told.length, 1);

  // A plan that cannot be read, or whose reading is from before it renewed, says nothing new.
  fake.plans.delete(ADA_ID);
  now.at += 2 * 60_000;
  await desk.check();
  assert.equal(fake.stopped.has(ADA_ID), true);
  fake.plans.set(ADA_ID, plan);
  now.at = resetsAt + 60_000;
  await desk.check();
  assert.equal(fake.stopped.has(ADA_ID), false);
  assert.equal(await desk.stoppedBy(ADA_ID), null);
  assert.equal(fake.cards.get("card-1")?.status, "ready");
});

test("a person's resume holds until the subscription renews, and a policy without a reserve stops nothing", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk } = deskFor(fake, now);
  const plan = { service: "openai-codex", name: "ChatGPT", left: 5 };
  fake.plans.set(ADA_ID, { ...plan, resetsAt: december(5) });
  await keepBack(10);
  await desk.check();
  assert.equal(await desk.resume(owner, ADA_ID), true);
  now.at += 2 * 60_000;
  await desk.check();
  assert.equal(fake.stopped.has(ADA_ID), false);

  now.at = december(6);
  fake.plans.set(ADA_ID, { ...plan, resetsAt: december(12) });
  await desk.check();
  assert.equal(fake.stopped.has(ADA_ID), true, "the next period has its own stop");
  await keepBack(0);
  await desk.check();
  assert.equal(fake.stopped.has(ADA_ID), false);
});

test("a Bot whose model costs nothing per call is named as unpriced and never stopped by a dollar budget", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk, told } = deskFor(fake, now);
  let ticks = 0;
  desk.subscribe(() => ticks++);
  await desk.check();
  await desk.setRule(owner, bot(BORA_ID), { limitCents: 1, warnPercent: 50 });
  const before = ticks;

  fake.free.set(BORA_ID, 19);
  now.at += 60_000;
  await desk.check();
  assert.ok(ticks > before, "unpriced use alone tells open screens to read again");
  const state = await desk.state();
  const bora = state.bots.find((bot) => bot.botId === BORA_ID);
  assert.deepEqual(
    [bora?.spent, bora?.unpriced, bora?.stoppedBy],
    [0, [{ model: "gpt-5.6-terra", service: "openai-codex" }], null],
  );
  assert.deepEqual(state.bots.find((bot) => bot.botId === ADA_ID)?.unpriced, []);
  assert.deepEqual(told, []);
  assert.equal(fake.stopped.size, 0);
});

test("a Bot's auxiliary calls count toward its budget, and alone can stop it", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk } = deskFor(fake, now);
  fake.spend.set(ADA_ID, 0.5);
  fake.auxiliary.set(ADA_ID, 0.2);
  await desk.check();
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 100, warnPercent: 80 });
  assert.equal((await desk.state()).bots.find((bot) => bot.botId === ADA_ID)?.spent, 0.5);

  // Titles, compression and reviews ran on a priced model; no session's total grew.
  fake.auxiliary.set(ADA_ID, 0.75);
  now.at += 60_000;
  await desk.check();
  const ada = (await desk.state()).bots.find((bot) => bot.botId === ADA_ID);
  assert.deepEqual([ada?.spent, ada?.stoppedBy], [1.05, "bot"]);
  assert.ok(fake.stopped.has(ADA_ID));
});

test("memory is billed to the company once and stays in the month it was used", async () => {
  const now = { at: december(3) };
  const fake = fakeHermes();
  fake.spend.set(ADA_ID, 0.75);
  const { desk } = deskFor(fake, now);
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 90, warnPercent: 80 });
  await desk.setRule(owner, company, { limitCents: 100, warnPercent: 80 });
  await recordModelUsage(
    store.db,
    "chat",
    { service: "test", model: "memory" },
    {
      input_tokens: 10,
      output_tokens: 1,
      cache_read_tokens: 0,
      reasoning_tokens: 0,
      cost_usd: 0.25,
    },
    now.at,
  );
  await desk.check();
  await desk.check();
  const current = await desk.state();
  assert.equal(current.spent, 1);
  assert.equal(current.memorySpent, 0.25);
  assert.equal(current.bots.find((bot) => bot.botId === ADA_ID)?.spent, 0.75);
  assert.equal(await desk.stoppedBy(ADA_ID), "company");
  now.at = new Date(2027, 0, 1, 12).getTime();
  await desk.check();
  const next = await desk.state();
  assert.equal(next.memorySpent, 0);
  assert.equal(next.previous?.memorySpent, 0.25);
  assert.equal(next.previous?.spent, 1);
  assert.equal(await desk.stoppedBy(ADA_ID), null);
});

test("a stored reading of another shape restarts the month's count instead of failing", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk } = deskFor(fake, now);
  // Written as raw JSON because the column's type admits only the current reading.
  const older = JSON.stringify({ at: december(1), byDay: { [DAY]: 0.4 }, byModel: {} });
  await store.db.run(
    sql`insert into budget_reading (bot_id, month, baseline, latest) values (${ADA_ID}, '2026-12', ${older}, ${older})`,
  );
  fake.spend.set(ADA_ID, 0.5);
  await desk.check();
  assert.equal((await desk.state()).bots.find((bot) => bot.botId === ADA_ID)?.spent, 0.5);
  fake.spend.set(ADA_ID, 0.75);
  now.at += 60_000;
  await desk.check();
  assert.equal((await desk.state()).bots.find((bot) => bot.botId === ADA_ID)?.spent, 0.75);
});

test("raising the limit above the spend lets the Bot run and releases what the stop parked", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk } = deskFor(fake, now);
  await desk.check();
  fake.spend.set(ADA_ID, 2);
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 150, warnPercent: 80 });
  assert.ok(fake.stopped.has(ADA_ID));

  now.at += 60_000;
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 500, warnPercent: 80 });
  assert.equal(fake.stopped.has(ADA_ID), false);
  assert.equal(fake.cards.get("card-1")?.status, "ready");
  assert.equal(await desk.stoppedBy(ADA_ID), null);
});

test("a card given to a stopped Bot waits too, and goes back with the rest", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk } = deskFor(fake, now);
  await desk.check();
  fake.spend.set(ADA_ID, 2);
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 150, warnPercent: 80 });
  fake.cards.set("card-4", { assignee: ADA_ID, status: "ready" });

  now.at += 60_000;
  await desk.check();
  assert.equal(fake.cards.get("card-4")?.status, "scheduled");
  now.at += 60_000;
  await desk.resume(owner, ADA_ID);
  assert.equal(fake.cards.get("card-4")?.status, "ready");
  assert.equal(fake.cards.get("card-1")?.status, "ready");
});

test("a card an escalation still waits on stays parked when the stop lifts", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk } = deskFor(fake, now);
  await desk.check();
  fake.spend.set(ADA_ID, 2);
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 150, warnPercent: 80 });
  await store.db.insert(decision).values({
    id: "d1",
    kind: "escalation",
    actorKind: "bot",
    actorId: ADA_ID,
    botId: ADA_ID,
    cardId: "card-1",
    status: "pending",
  });

  now.at += 60_000;
  await desk.setRule(owner, bot(ADA_ID), null);
  assert.equal(fake.stopped.has(ADA_ID), false);
  assert.equal(fake.cards.get("card-1")?.status, "scheduled");
});

test("a resumed Bot runs for the rest of the month until its budget changes", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk } = deskFor(fake, now);
  await desk.check();
  fake.spend.set(ADA_ID, 2);
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 150, warnPercent: 80 });

  now.at += 60_000;
  assert.equal(await desk.resume(owner, ADA_ID), true);
  assert.equal(fake.stopped.has(ADA_ID), false);
  fake.spend.set(ADA_ID, 3);
  now.at += 60_000;
  await desk.check();
  assert.equal(fake.stopped.has(ADA_ID), false);
  assert.equal(await desk.resume(owner, ADA_ID), false);

  now.at += 60_000;
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 250, warnPercent: 80 });
  assert.ok(fake.stopped.has(ADA_ID));
});

test("the company budget stops every Bot, and a Bot its own budget also stops waits for both", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk, told } = deskFor(fake, now);
  await desk.check();
  fake.spend.set(ADA_ID, 2);
  fake.spend.set(BORA_ID, 1);
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 150, warnPercent: 80 });
  now.at += 60_000;
  await desk.setRule(owner, company, { limitCents: 250, warnPercent: 80 });

  assert.deepEqual([...fake.stopped.keys()].sort(), [ADA_ID, BORA_ID, MAIN_ID]);
  assert.equal(told.filter((note) => note.event === "stopped" && note.botId === "").length, 1);
  // The main profile shares the root, so its routines are paused instead of held by a sentinel.
  assert.equal(fake.routines.get(MAIN_ID)?.get(`${MAIN_ID}-daily`), false);
  assert.equal(fake.cards.get("card-3")?.status, "scheduled");
  const state = await desk.state();
  assert.equal(state.bots.find((bot) => bot.botId === ADA_ID)?.stoppedBy, "bot");
  assert.equal(state.bots.find((bot) => bot.botId === BORA_ID)?.stoppedBy, "company");

  now.at += 60_000;
  await desk.setRule(owner, company, null);
  assert.deepEqual([...fake.stopped.keys()], [ADA_ID]);
  assert.equal(fake.routines.get(MAIN_ID)?.get(`${MAIN_ID}-daily`), true);
  assert.equal(fake.cards.get("card-3")?.status, "ready");
  assert.equal(fake.cards.get("card-1")?.status, "scheduled");

  now.at += 60_000;
  await desk.setRule(owner, bot(ADA_ID), null);
  assert.equal(fake.stopped.size, 0);
  assert.equal(fake.cards.get("card-1")?.status, "ready");
});

test("a team budget stops every Bot under its lead in the chart, and a Bot moved out runs again", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk, teams } = deskFor(fake, now);
  await store.db.insert(orgMember).values([
    { id: `bot:${ADA_ID}`, reportsTo: "person:u1" },
    { id: `bot:${BORA_ID}`, reportsTo: `bot:${ADA_ID}` },
  ]);
  await desk.check();
  fake.spend.set(ADA_ID, 3.2);
  fake.spend.set(BORA_ID, 1);
  fake.spend.set(MAIN_ID, 9);
  await desk.setRule(
    owner,
    { botId: null, team: "person:u1" },
    { limitCents: 300, warnPercent: 80 },
  );

  assert.deepEqual([...fake.stopped.keys()].sort(), [ADA_ID, BORA_ID]);
  assert.match(fake.stopped.get(BORA_ID) ?? "", /\$4\.20 of its team's \$3\.00 budget/);
  assert.deepEqual(teams, ["stopped person:u1 Deniz"]);
  let state = await desk.state();
  assert.deepEqual(
    state.teams.map((team) => [team.lead, team.name, team.bots, team.spent]),
    [
      [`bot:${ADA_ID}`, "ADA", [ADA_ID, BORA_ID], 4.2],
      ["person:u1", "Deniz", [ADA_ID, BORA_ID], 4.2],
    ],
  );
  const bora = state.bots.find((bot) => bot.botId === BORA_ID);
  assert.deepEqual([bora?.stoppedBy, bora?.stopTeam], ["team", "person:u1"]);
  assert.equal(await desk.stoppedBy(BORA_ID), "team");

  // bora now reports to nobody: it leaves the team, whose spend still holds ada.
  await store.db
    .update(orgMember)
    .set({ reportsTo: null })
    .where(eq(orgMember.id, `bot:${BORA_ID}`));
  now.at += 60_000;
  await desk.applyNow();
  assert.deepEqual([...fake.stopped.keys()], [ADA_ID]);
  state = await desk.state();
  assert.equal(state.teams.find((team) => team.lead === "person:u1")?.spent, 3.2);
  assert.equal(state.bots.find((bot) => bot.botId === BORA_ID)?.stoppedBy, null);

  assert.equal(
    setBudgetInputSchema.safeParse({ botId: ADA_ID, team: "person:u1", limitCents: 100 }).success,
    false,
    "a budget is one Bot's or one team's",
  );
});

test("a paused team stops its Bots alone, and its end releases their cards", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk, told } = deskFor(fake, now);
  const team = "person:u1";
  await store.db.insert(orgMember).values([{ id: `bot:${ADA_ID}`, reportsTo: team }]);
  await desk.check();
  assert.equal(await desk.pauseTeam(owner, team, true), true);
  assert.equal(await desk.pauseTeam(owner, team, true), false, "it already stood so");

  assert.deepEqual([...fake.stopped.keys()], [ADA_ID]);
  assert.match(fake.stopped.get(ADA_ID) ?? "", /paused its team/);
  assert.deepEqual(fake.ended, [ADA_ID]);
  assert.equal(fake.cards.get("card-1")?.status, "scheduled");
  assert.equal(fake.cards.get("card-3")?.status, "todo", "another team's work goes on");
  assert.deepEqual(told, [], "a pause is no news of a budget");
  const state = await desk.state();
  assert.deepEqual(
    state.pausedTeams.map((row) => row.team),
    [team],
  );
  const ada = state.bots.find((each) => each.botId === ADA_ID);
  assert.deepEqual([ada?.stoppedBy, ada?.stopTeam], ["teamPause", team]);
  // A pass that finds no budget for the stop does not end it.
  now.at += 60_000;
  await desk.applyNow();
  assert.ok(fake.stopped.has(ADA_ID));

  const [entry] = (await listAudit(store.db, { limit: 1 })).entries;
  assert.ok(entry?.subject === "teamPause" && entry.paused && entry.undoable);
  assert.deepEqual(await undoChange(store.db, owner, entry.id), { subject: "teamPause" });
  await desk.applyTeamPauses();
  assert.equal(fake.stopped.size, 0);
  assert.equal(fake.cards.get("card-1")?.status, "ready");
});

test("a Bot a person resumes works while its team stays paused, and one that leaves works too", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk } = deskFor(fake, now);
  await store.db.insert(orgMember).values([
    { id: `bot:${ADA_ID}`, reportsTo: "person:u1" },
    { id: `bot:${BORA_ID}`, reportsTo: "person:u1" },
  ]);
  await desk.check();
  await desk.pauseTeam(owner, "person:u1", true);
  now.at += 60_000;
  assert.equal(await desk.resume(owner, ADA_ID), true);
  await desk.applyNow();
  assert.deepEqual([...fake.stopped.keys()], [BORA_ID]);

  await store.db
    .update(orgMember)
    .set({ reportsTo: null })
    .where(eq(orgMember.id, `bot:${BORA_ID}`));
  await desk.applyNow();
  assert.equal(fake.stopped.size, 0);
});

test("a missing reading keeps a limit in force across a month change until Hermes reports", async () => {
  const fake = fakeHermes();
  const now = { at: december(30) };
  const { desk } = deskFor(fake, now);
  fake.spend.set(ADA_ID, 2);
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 150, warnPercent: 80 });
  assert.equal(await desk.stoppedBy(ADA_ID), "bot");
  const usage = fake.hermes.usage;
  fake.hermes.usage = async (id) => {
    if (id === ADA_ID) throw new Error("offline");
    return usage(id);
  };
  await desk.check();
  assert.equal((await desk.state()).spent, 2);
  now.at = new Date(2027, 0, 1, 1).getTime();
  await desk.check();
  assert.equal(await desk.stoppedBy(ADA_ID), "bot");
  assert.deepEqual((await desk.state()).missing, [ADA_ID]);
  fake.hermes.usage = usage;
  await desk.check();
  assert.equal(await desk.stoppedBy(ADA_ID), null);
  assert.deepEqual((await desk.state()).missing, []);
});

test("a company cannot lose an existing stop because one Bot has an incomplete reading", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk } = deskFor(fake, now);
  fake.spend.set(ADA_ID, 2);
  await desk.setRule(owner, company, { limitCents: 150, warnPercent: 80 });
  const usage = fake.hermes.usage;
  fake.hermes.usage = async (id) =>
    id === ADA_ID ? { byDay: {}, byModel: {}, unpriced: {}, auxiliary: 0 } : usage(id);
  await desk.check();
  assert.equal((await desk.state()).spent, 2);
  assert.equal(await desk.stoppedBy(BORA_ID), "company");
  assert.deepEqual((await desk.state()).missing, [ADA_ID]);
});

test("a new month lifts last month's stops and counts from zero", async () => {
  const fake = fakeHermes();
  const now = { at: december(30) };
  const { desk } = deskFor(fake, now);
  await desk.check();
  fake.spend.set(ADA_ID, 2);
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 150, warnPercent: 80 });
  assert.ok(fake.stopped.has(ADA_ID));

  now.at = new Date(2027, 0, 1, 9).getTime();
  await desk.check();
  assert.equal(fake.stopped.has(ADA_ID), false);
  const state = await desk.state();
  assert.equal(state.month, "2027-01");
  assert.equal(state.bots.find((bot) => bot.botId === ADA_ID)?.spent, 0);
  const kinds = await store.db
    .select({ kind: budgetEvent.kind, month: budgetEvent.month })
    .from(budgetEvent)
    .orderBy(asc(budgetEvent.at));
  assert.deepEqual(kinds.at(-1), { kind: "lifted", month: "2026-12" });
});

test("the month before stays readable after the turn, under its budgets as they stood", async () => {
  const fake = fakeHermes();
  const now = { at: december(30) };
  const { desk } = deskFor(fake, now);
  await desk.check();
  assert.equal((await desk.state()).previous, null, "nothing was read in November");
  fake.spend.set(ADA_ID, 2);
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 150, warnPercent: 80 });

  now.at = new Date(2027, 0, 1, 9).getTime();
  await desk.check();
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 500, warnPercent: 80 });
  const state = await desk.state();
  assert.equal(state.rules.find((rule) => rule.botId === ADA_ID)?.limitCents, 500);
  const previous = state.previous;
  assert.equal(previous?.month, "2026-12");
  assert.deepEqual(
    previous?.rules.find((rule) => rule.botId === ADA_ID),
    { botId: ADA_ID, team: null, limitCents: 150, warnPercent: 80 },
    "the limit as December ended, not January's",
  );
  const ada = previous?.bots.find((each) => each.botId === ADA_ID);
  assert.equal(ada?.spent, 2);
  assert.equal(ada?.stoppedBy, "bot");
  assert.equal(previous?.spent, 2);
});

test("a budget change is an audit entry, and undoing it brings the budget before it back", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk } = deskFor(fake, now);
  await desk.check();
  fake.spend.set(ADA_ID, 2);
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 500, warnPercent: 80 });
  now.at += 60_000;
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 150, warnPercent: 60 });
  assert.ok(fake.stopped.has(ADA_ID));
  // The same values again change nothing and record nothing.
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 150, warnPercent: 60 });

  const { entries } = await listAudit(store.db, { limit: 10 });
  assert.equal(entries.length, 2);
  const [latest, first] = entries;
  assert.equal(latest?.subject, "budget");
  if (latest?.subject !== "budget" || first?.subject !== "budget") return;
  assert.deepEqual(
    { botId: latest.botId, before: latest.before, after: latest.after, undoable: latest.undoable },
    {
      botId: ADA_ID,
      before: { limitCents: 500, warnPercent: 80 },
      after: { limitCents: 150, warnPercent: 60 },
      undoable: true,
    },
  );
  assert.deepEqual([first.before, first.undoable], [null, false]);

  assert.deepEqual(await undoChange(store.db, owner, latest.id), {
    subject: "budget",
    botId: ADA_ID,
    team: null,
  });
  await desk.applyNow();
  assert.equal(fake.stopped.has(ADA_ID), false);
  const [rule] = (await desk.state()).rules;
  assert.deepEqual([rule?.limitCents, rule?.warnPercent], [500, 80]);
  const after = (await listAudit(store.db, { limit: 10 })).entries;
  assert.equal(after[0]?.undoes, latest.id);
  assert.equal(after[1]?.undone, true);
});

test("the policy and a budget share the record id `company` in the log without hiding each other", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk } = deskFor(fake, now);
  await desk.setRule(owner, company, { limitCents: 10_000, warnPercent: 80 });
  const { changePolicy, DEFAULT_POLICY } = await import("./policy");
  await changePolicy(store.db, owner, { ...DEFAULT_POLICY, spendLimitCents: 1_000 }, null);

  const { entries } = await listAudit(store.db, { limit: 10 });
  assert.deepEqual(entries.map((entry) => [entry.subject, entry.undoable]).sort(), [
    ["budget", true],
    ["policy", true],
  ]);
});

test("pausing the company names who paused it and keeps that pause until someone resumes", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk } = deskFor(fake, now);
  await desk.check();
  let ticks = 0;
  desk.subscribe(() => ticks++);

  assert.equal(await desk.pauseAll(owner), true);
  assert.equal(await desk.isPaused(), true);
  assert.equal(await desk.pauseAll({ kind: "bot", id: ADA_ID }), false);
  const { paused } = await desk.state();
  assert.deepEqual(paused, {
    since: december(3),
    by: { kind: "person", id: "u1", name: "Deniz" },
  });
  assert.equal(ticks, 1);

  assert.equal(await desk.resumeAll(owner), true);
  assert.equal(await desk.isPaused(), false);
  assert.equal((await desk.state()).paused, null);
  assert.equal(ticks, 2);
});

test("resuming a company that is not paused changes nothing, and a budget stop outlasts a resume", async () => {
  const fake = fakeHermes();
  const now = { at: december(3) };
  const { desk } = deskFor(fake, now);
  await desk.setRule(owner, bot(ADA_ID), { limitCents: 100, warnPercent: 80 });
  fake.spend.set(ADA_ID, 2);
  now.at += 60_000;
  await desk.check();
  assert.equal(await desk.resumeAll(owner), false);

  // An independent pause remains in force when the company resumes (ADR-024).
  fake.pause.held = { since: null, by: null };
  assert.equal((await desk.state()).pauseDelivery.independent, 1);
  assert.equal(await desk.isPaused(), true);
  assert.equal(await desk.pauseAll(owner), true);
  assert.equal(await desk.resumeAll(owner), true);
  assert.equal(await desk.isPaused(), true);
  assert.deepEqual(fake.pause.held, { since: null, by: null });
  assert.equal(await desk.stoppedBy(ADA_ID), "bot");
  assert.equal(fake.stopped.has(ADA_ID), true);
});

test("a home that does not answer is not taken for a pause where work can wait", async () => {
  const fake = fakeHermes();
  const { desk } = deskFor(fake, { at: december(3) });
  assert.equal(await desk.isHeld(ADA_ID), false);
  const answers = fake.hermes.pauses;
  fake.hermes.pauses = async () => ["failed"];
  await assert.rejects(desk.isHeld(ADA_ID));
  fake.hermes.pauses = answers;
  assert.equal(await desk.pauseAll(owner), true);
  assert.equal(await desk.isHeld(ADA_ID), true);
});
