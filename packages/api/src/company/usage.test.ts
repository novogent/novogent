import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { HermesApiError, HermesHub } from "@novogent/hermes";
import type { z } from "zod";

import { call } from "@orpc/server";
import { appRouter } from "../routers";
import { enrollmentFixture } from "./enrollment.fixtures";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { companyUsage, companySpend } from "./usage";

const NOW = new Date(2026, 11, 3, 15).getTime();

/** Only ada has usage. The main Bot is idle and bora's routes are gone. */
async function fakeHub(t: TestContext) {
  const store = createTestDatabase();
  t.after(() => store.close());
  const hub = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
  t.after(() => hub.close());
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  const answers: Record<string, unknown> = {
    "default /api/analytics/usage": { daily: [] },
    "default /api/analytics/models": { models: [] },
    "ada /api/analytics/usage": {
      daily: [
        { day: "2026-11-26", input_tokens: 5, output_tokens: 5, estimated_cost: 9, api_calls: 1 },
        {
          day: "2026-12-02",
          input_tokens: 100,
          output_tokens: 40,
          estimated_cost: 0.5,
          api_calls: 3,
        },
      ],
    },
    "ada /api/analytics/models": {
      models: [
        {
          model: "big",
          provider: "openrouter",
          input_tokens: 80,
          output_tokens: 30,
          estimated_cost: 0.4,
          actual_cost: 0.45,
          api_calls: 2,
        },
        {
          model: "plan",
          provider: "openai-codex",
          input_tokens: 20,
          output_tokens: 10,
          estimated_cost: 0,
          api_calls: 1,
        },
      ],
    },
    " /api/model/options": { providers: [{ slug: "openrouter", name: "OpenRouter" }] },
  };
  hub.api.request = async <T>(
    _method: string,
    path: string,
    request: { profile?: string; schema: z.ZodType<T> },
  ): Promise<T> => {
    const answer = answers[`${request.profile ?? ""} ${path}`];
    if (answer === undefined) throw new HermesApiError("no such profile", 404);
    return request.schema.parse(answer);
  };
  return { hub, context: { db: store.db, hermes: async () => hub } };
}

test("usage counts each namesake once and names a missing home", async (t) => {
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
  const [first, other] = await roster();
  assert.ok(first && other);
  for (const hub of [primary, second]) {
    const row = { estimated_cost: 0.25, api_calls: 1, input_tokens: 8 };
    Object.assign(hub.api, {
      request: async (_method: string, path: string, options: { profile?: string }) => {
        if (path === "/api/model/options") return { providers: [] };
        assert.equal(options.profile, "default");
        if (path === "/api/analytics/usage")
          return { daily: [{ ...row, day: "2026-12-03" }], by_task: [{ estimated_cost: 0.1 }] };
        if (path === "/api/analytics/models")
          return {
            models: [
              { ...row, model: "test", provider: "custom" },
              { model: "free", provider: "included", api_calls: 2 },
            ],
          };
        throw new Error("Unexpected route");
      },
    });
  }
  const read = () => call(appRouter.budget.usage, { days: 7 }, { context });
  const snapshots = await companySpend(context);
  assert.equal(snapshots.size, 2);
  assert.equal(snapshots.get(first.id)?.auxiliary, 0.1);
  assert.equal(snapshots.get(other.id)?.byDay["2026-12-03"], 0.25);
  assert.deepEqual(await companySpend(context), snapshots);
  const all = await read();
  assert.equal(all.total.cost, 0.5);
  assert.equal(all.total.calls, 6);
  assert.equal(all.unpriced, true);
  assert.deepEqual(all.byBot.map((row) => row.botId).sort(), [first.id, other.id].sort());
  assert.deepEqual(await read(), all);
  await installations.disconnect(id);
  assert.equal((await companySpend(context)).get(other.id), null);
  const partial = await read();
  assert.equal(partial.total.cost, 0.25);
  assert.deepEqual(partial.missing, [other.id]);
  await installations.attachRemote(connect(), id);
  assert.deepEqual(await read(), all);
});

test("usage sums each call's cost per service, model and Bot over every day of the window", async (t) => {
  const { hub, context } = await fakeHub(t);
  const usage = await companyUsage(context, 7, NOW);
  assert.equal(usage.byDay.length, 7);
  assert.deepEqual(
    [usage.byDay[0]?.day, usage.byDay.at(-1)?.day],
    ["2026-11-27", "2026-12-03"],
    "the last seven local days, today last; Hermes's day before them is left out",
  );
  assert.equal(usage.byDay.find((day) => day.day === "2026-12-02")?.tokens.input, 100);
  assert.equal(usage.total.cost, 0.45, "a service's own figure wins over the estimate");
  assert.deepEqual(usage.total.tokens, { input: 100, output: 40, cacheRead: 0, reasoning: 0 });
  assert.deepEqual(
    usage.byService.map((each) => [each.service, each.name, each.calls]),
    [
      ["openrouter", "OpenRouter", 2],
      ["openai-codex", "openai-codex", 1],
    ],
  );
  assert.equal(usage.unpriced, true, "a plan's call costs nothing to Hermes");
  assert.deepEqual(
    usage.byBot.map((each) => each.botId),
    [botIdOf(hub, "ada")],
  );
  assert.deepEqual(usage.missing, [botIdOf(hub, "bora")], "a Bot Hermes cannot read is named");
});

test("the memory service's own calls join the total, their service and model, and show as Memory", async (t) => {
  const { context } = await fakeHub(t);
  const line = {
    cost: 0.01,
    tokens: { input: 50, output: 10, cacheRead: 0, reasoning: 0 },
    calls: 2,
  };
  const memory = [{ day: "2026-12-03", service: "openrouter", model: "embed-small", line }];
  const without = await companyUsage(context, 7, NOW);
  const usage = await companyUsage(context, 7, NOW, { memory, apps: [] });
  assert.equal(usage.total.calls, without.total.calls + 2);
  assert.deepEqual(usage.memory, line);
  assert.equal(usage.byService.find((each) => each.service === "openrouter")?.calls, 4);
  assert.equal(usage.byDay.at(-1)?.calls, (without.byDay.at(-1)?.calls ?? 0) + 2);
  assert.ok(usage.byModel.some((each) => each.model === "embed-small"));
  assert.ok(!usage.byBot.some((each) => each.botId === "memory"), "memory is not a Bot");
});
