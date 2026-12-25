import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { budgetEvent, companyPauseEvent } from "@novogent/db/schema/budget";
import { decision } from "@novogent/db/schema/company";
import { workHold } from "@novogent/db/schema/waiting";
import { eq } from "drizzle-orm";
import { budget } from "@novogent/hermes";
import { call } from "@orpc/server";

import { appRouter } from "../routers";
import { BudgetDesk, budgetHermes, budgetDesk, cardHeld } from "./budget";
import { enrollmentFixture } from "./enrollment.fixtures";
import { writeMemberIn } from "./organization";
import { localDay } from "./usage";

async function setup(t: TestContext) {
  const { db, owner, installations, connect, second, roster } = await enrollmentFixture(t);
  const primary = await installations.resolve();
  const id = await installations.attachRemote(connect());
  const context = {
    db,
    session: owner,
    installations,
    hermes: installations.resolve,
    trustedOrigins: [],
  };
  const actor = { kind: "person", id: owner.user.id } as const;
  const [first, other] = await roster();
  assert.ok(first && other);
  const roots: string[] = [];
  t.after(async () => {
    for (const root of roots) await rm(root, { recursive: true, force: true });
  });
  const costs = [0.6, 0.5];
  const interrupted: number[] = [];
  for (const [index, hub] of [primary, second].entries()) {
    const root = await mkdtemp(join(tmpdir(), "novogent-budget-home-"));
    roots.push(root);
    Object.assign(hub.bot("default"), {
      listTopics: async () => [],
      interrupt: async () => {
        interrupted.push(index);
      },
    });
    Object.assign(hub.api, {
      request: async (_method: string, path: string) => {
        switch (path) {
          case "/api/profiles":
            return { profiles: [{ name: "default", path: root, is_default: true }] };
          case "/api/cron/jobs":
            return [];
          case "/api/plugins/kanban/board":
            return { columns: [] };
          case "/api/analytics/usage":
            return { daily: [{ day: localDay(Date.now(), 0), estimated_cost: costs[index] }] };
          case "/api/analytics/models":
            return {
              models: [
                { model: "priced", provider: "test", api_calls: 1, estimated_cost: costs[index] },
              ],
            };
          default:
            throw new Error("Unexpected request");
        }
      },
    });
  }
  const desk = budgetDesk(context);
  const flags = () =>
    roots.map((root) => existsSync(join(root, "novogent", budget.BUDGET_STOP_FILE)));
  const rule = (botId: string | null, team: string | null, limitCents: number | null) =>
    call(appRouter.budget.set, { botId, team, limitCents, warnPercent: 80 }, { context });
  return {
    context,
    actor,
    first,
    other,
    id,
    connect,
    desk,
    flags,
    interrupted,
    rule,
    costs,
    roots,
  };
}

test("a local card number cannot hold the same number on another installation", async (t) => {
  const {
    context: { db },
    first,
    other,
    rule,
  } = await setup(t);
  const card = "card-1";
  await db.insert(decision).values({
    id: "waiting",
    kind: "escalation",
    actorKind: "bot",
    actorId: first.id,
    botId: first.id,
    cardId: card,
    status: "pending",
  });
  assert.equal(await cardHeld(db, first.id, card), true);
  assert.equal(await cardHeld(db, other.id, card), false);
  await rule(other.id, null, 40);
  await db
    .update(budgetEvent)
    .set({ data: { cards: [card], routines: [] } })
    .where(eq(budgetEvent.kind, "stopped"));
  assert.equal(await cardHeld(db, other.id, card), true);
  assert.equal(await cardHeld(db, first.id, card, "waiting"), false);
  await db
    .insert(workHold)
    .values({ botId: first.id, kind: "card", workId: "card-2", cause: "account" });
  assert.equal(await cardHeld(db, first.id, "card-2"), true);
  assert.equal(await cardHeld(db, other.id, "card-2"), false);
});

test("a separate pause on a companion leaves primary groups and unrelated Bots working", async (t) => {
  const { desk, first, other, roots, flags, rule, context, id } = await setup(t);
  const remote = roots[1];
  assert.ok(remote);
  await writeFile(join(remote, "ESTOP"), "manual", { flag: "wx" });
  assert.equal(await desk.isPaused(), false);
  assert.equal(await desk.canStart(first.id), true);
  assert.equal(await desk.canStart(other.id), false);
  assert.equal((await desk.state()).pauseDelivery.independent, 1);
  await rule(other.id, null, 40);
  assert.deepEqual(flags(), [false, true]);
  await context.installations.disconnect(id);
  await rule(other.id, null, null);
  assert.equal(await desk.stoppedBy(other.id), "bot");
  assert.equal(await desk.canStart(first.id), true);
});

test("a company pause survives a partition and desk restart and leaves a narrower stop intact", async (t) => {
  const { context, actor, other, desk, flags, rule, id, connect, roots } = await setup(t);
  const sentinels = () => roots.map((root) => existsSync(join(root, "ESTOP")));
  await rule(other.id, null, 40);
  await context.installations.disconnect(id);
  const pause = () => call(appRouter.budget.pauseAll, undefined, { context });
  assert.equal((await pause()).paused, true);
  assert.equal((await pause()).paused, false);
  assert.deepEqual(sentinels(), [true, false]);
  assert.equal((await desk.state()).pauseDelivery.pending, 1);
  await context.installations.attachRemote(connect(), id);
  const recovered = new BudgetDesk(context.db, async () => budgetHermes(context));
  await recovered.check();
  assert.equal(await recovered.isPaused(), true);
  assert.deepEqual(sentinels(), [true, true]);
  assert.equal((await recovered.state()).pauseDelivery.confirmed, 2);
  await context.installations.disconnect(id);
  assert.equal(await recovered.resumeAll(actor), true);
  assert.deepEqual(sentinels(), [false, true]);
  await context.installations.attachRemote(connect(), id);
  await desk.check();
  assert.deepEqual(sentinels(), [false, false]);
  assert.deepEqual(flags(), [false, true]);
  assert.deepEqual(
    (await context.db.select().from(companyPauseEvent)).map((row) => [row.actorId, row.paused]),
    [
      [actor.id, true],
      [actor.id, false],
    ],
  );
});

test("an offline stop and its later release survive separate desk restarts without replaying the audit", async (t) => {
  const { context, other, desk, flags, rule, id, connect } = await setup(t);
  await desk.check();
  await context.installations.disconnect(id);
  const offline = await rule(null, null, 100);
  assert.deepEqual(flags(), [true, false]);
  assert.equal(await desk.stoppedBy(other.id), "company");
  assert.equal(await desk.canStart(other.id), false);
  assert.equal(offline.bots.find((row) => row.botId === other.id)?.stoppedBy, null);
  assert.ok(
    offline.delivery.some(
      (row) => row.botId === other.id && row.status === "pending" && row.action === "stop",
    ),
  );
  const reopen = () => new BudgetDesk(context.db, async () => budgetHermes(context));
  const resumed = reopen();
  await context.installations.attachRemote(connect(), id);
  await resumed.check();
  assert.deepEqual(flags(), [true, true]);
  assert.equal(
    (await resumed.state()).bots.find((row) => row.botId === other.id)?.stoppedBy,
    "company",
  );
  await context.installations.disconnect(id);
  assert.equal((await resumed.state()).bots.find((row) => row.botId === other.id)?.stoppedBy, null);
  const released = await rule(null, null, null);
  assert.equal(await desk.canStart(other.id), false);
  assert.deepEqual(flags(), [false, true]);
  assert.ok(
    released.delivery.some(
      (row) => row.botId === other.id && row.action === "resume" && row.status === "pending",
    ),
  );
  await context.installations.attachRemote(connect(), id);
  const online = reopen();
  await online.check();
  assert.equal(await online.canStart(other.id), true);
  assert.deepEqual(flags(), [false, false]);
  const events = await context.db.select().from(budgetEvent);
  assert.equal(events.filter((row) => row.kind === "stopped").length, 2);
  assert.equal(events.filter((row) => row.kind === "lifted").length, 2);
});

test("a team threshold combines two homes and resumes only the Bots without their own limit", async (t) => {
  const { context, actor, first, other, desk, flags, interrupted, rule } = await setup(t);
  const team = `person:${actor.id}`;
  for (const member of [first, other]) {
    await context.db.transaction((tx) =>
      writeMemberIn(tx, actor, `bot:${member.id}`, { title: null, keeps: null, reportsTo: team }),
    );
  }
  const state = await rule(null, team, 100);
  assert.equal(state.spent, 1.1);
  assert.equal(state.teams.find((row) => row.lead === team)?.spent, 1.1);
  assert.deepEqual(flags(), [true, true]);
  assert.deepEqual(interrupted.sort(), [0, 1]);
  await Promise.all([desk.check(), desk.check()]);
  const events = await context.db.select().from(budgetEvent);
  assert.equal(events.filter((row) => row.kind === "stopped").length, 2);
  await rule(other.id, null, 40);
  await rule(null, team, null);
  assert.deepEqual(flags(), [false, true]);
  assert.equal(await desk.stoppedBy(first.id), null);
  assert.equal(await desk.stoppedBy(other.id), "bot");
  await rule(other.id, null, null);
  assert.deepEqual(flags(), [false, false]);
});
