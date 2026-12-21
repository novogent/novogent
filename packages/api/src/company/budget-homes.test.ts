import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { budgetEvent } from "@novogent/db/schema/budget";
import { budget } from "@novogent/hermes";
import { call } from "@orpc/server";

import { appRouter } from "../routers";
import { budgetDesk } from "./budget";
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
