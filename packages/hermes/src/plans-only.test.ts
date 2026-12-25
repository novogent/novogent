import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import type { HermesHub } from "./hub";
import { CLAUDE_PLAN, readAccounts } from "./accounts";
import { allows, billsPerCall, readPlansOnly, setPlansOnly } from "./plans-only";

interface Config {
  fallback_providers: unknown[];
  auxiliary: Record<string, unknown>;
  plugins?: unknown;
}

/** One Hermes with a plan and a service billed per call, keeping what is written to it. */
function hermes(home: string) {
  const config: Config = {
    fallback_providers: [
      { provider: "openrouter", model: "x/y" },
      { provider: "openai-codex", model: "gpt-5.5" },
    ],
    auxiliary: {},
  };
  const helpers = new Map<string, { provider: string; model: string }>();
  const main = { model: "gpt-5.5" };
  const request = async (
    method: string,
    path: string,
    {
      body,
      schema,
    }: { body?: Record<string, unknown>; schema: { parse: (raw: unknown) => unknown } },
  ) => {
    const answer = () => {
      switch (`${method} ${path}`) {
        case "GET /api/model/options":
          return {
            model: main.model,
            provider: "openai-codex",
            providers: [
              {
                slug: "openai-codex",
                name: "ChatGPT",
                is_current: true,
                authenticated: true,
                models: ["gpt-5.5"],
              },
              { slug: "openrouter", name: "OpenRouter", authenticated: true, models: ["x/y"] },
            ],
          };
        case "GET /api/providers/oauth":
          return {
            providers: [
              {
                id: "openai-codex",
                name: "ChatGPT",
                flow: "device_code",
                status: { logged_in: true },
              },
            ],
          };
        case "GET /api/env":
          return {};
        case "GET /api/providers/custom-endpoints":
          return { endpoints: [] };
        case "GET /api/model/auxiliary":
          return { tasks: [...helpers].map(([task, pick]) => ({ task, ...pick })) };
        case "POST /api/model/set":
          helpers.set(String(body?.task), {
            provider: String(body?.provider),
            model: String(body?.model),
          });
          return { ok: true };
        case "GET /api/config":
          return config;
        case "PUT /api/config": {
          const next = (body?.config ?? {}) as Partial<Config>;
          if (next.fallback_providers) config.fallback_providers = next.fallback_providers;
          Object.assign(config.auxiliary, next.auxiliary);
          return { ok: true };
        }
        default:
          return assert.fail(`Unexpected ${method} ${path}`);
      }
    };
    return schema.parse(answer());
  };
  const hub = {
    install: { home },
    api: { request },
    listBots: async () => [{ name: "default" }],
  } as unknown as HermesHub;
  return { hub, config, helpers, main };
}

test("only plans are left to back up and help, and switching it off puts the rest back", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "novogent-plans-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const { hub, config, helpers, main } = hermes(home);
  const before = [...config.fallback_providers];

  await setPlansOnly(hub, true);
  assert.deepEqual(config.fallback_providers, [{ provider: "openai-codex", model: "gpt-5.5" }]);
  assert.deepEqual(helpers.get("vision"), { provider: "openai-codex", model: "gpt-5.5" });
  assert.equal(config.auxiliary.free_only, true);
  const state = await readPlansOnly(hub);
  assert.equal(allows(state, "openai-codex"), true);
  assert.equal(allows(state, "openrouter"), false);
  const found = await readAccounts(hub);
  const [plan] = found.options.providers;
  assert.ok(plan);
  assert.equal(billsPerCall({ ...plan, slug: CLAUDE_PLAN }, found), false);

  // The main Bot has another model by the time the services are read again.
  main.model = "gpt-5.5-mini";
  await setPlansOnly(hub, true);
  await setPlansOnly(hub, false);
  assert.deepEqual(config.fallback_providers, before);
  assert.equal(helpers.get("vision")?.provider, "auto");
  assert.equal(allows(await readPlansOnly(hub), "openrouter"), true);
});
