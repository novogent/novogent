import assert from "node:assert/strict";
import { test } from "node:test";

import { HermesApiError } from "@novogent/hermes";
import type { z } from "zod";

import { companyUsage } from "./usage";

const NOW = new Date(2026, 11, 3, 15).getTime();

/** Hermes's analytics routes as two Bots' usage reads them; `bora`'s are gone. */
function fakeHub() {
  const answers: Record<string, unknown> = {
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
  return {
    api: {
      async request<T>(
        _method: string,
        path: string,
        request: { profile?: string; schema: z.ZodType<T> },
      ): Promise<T> {
        const answer = answers[`${request.profile ?? ""} ${path}`];
        if (answer === undefined) throw new HermesApiError("no such profile", 404);
        return request.schema.parse(answer);
      },
    },
    listBots: async () => [{ name: "ada" }, { name: "bora" }],
  };
}

test("usage sums each call's cost per service, model and Bot over every day of the window", async () => {
  const usage = await companyUsage(fakeHub(), 7, NOW);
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
    ["ada"],
  );
  assert.deepEqual(usage.missing, ["bora"], "a Bot Hermes cannot read is named, not dropped");
});

test("the memory service's own calls join the total, their service and model, and show as Memory", async () => {
  const line = {
    cost: 0.01,
    tokens: { input: 50, output: 10, cacheRead: 0, reasoning: 0 },
    calls: 2,
  };
  const memory = [{ day: "2026-12-03", service: "openrouter", model: "embed-small", line }];
  const without = await companyUsage(fakeHub(), 7, NOW);
  const usage = await companyUsage(fakeHub(), 7, NOW, memory);
  assert.equal(usage.total.calls, without.total.calls + 2);
  assert.deepEqual(usage.memory, line);
  assert.equal(usage.byService.find((each) => each.service === "openrouter")?.calls, 4);
  assert.equal(usage.byDay.at(-1)?.calls, (without.byDay.at(-1)?.calls ?? 0) + 2);
  assert.ok(usage.byModel.some((each) => each.model === "embed-small"));
  assert.ok(!usage.byBot.some((each) => each.botId === "memory"), "memory is not a Bot");
});
