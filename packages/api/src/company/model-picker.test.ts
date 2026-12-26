import assert from "node:assert/strict";
import { test } from "node:test";

import { budgetRule } from "@novogent/db/schema/budget";
import type { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";
import type { z } from "zod";

import { appRouter } from "../routers/index";
import { enrollmentFixture } from "./enrollment.fixtures";

function catalog(hub: HermesHub, available: string, fresh?: string) {
  const writes: unknown[] = [];
  let metadata: unknown = {};
  let effort = "medium";
  Object.assign(hub.bot("default"), {
    getConfig: async () => ({ value: effort }),
    botChatSessionId: async () => "main",
    call: async (method: string, input: Record<string, unknown>) => {
      switch (method) {
        case "model.options": {
          assert.equal(input.explicit_only, true);
          const models = ["same", available];
          if (input.refresh && fresh) models.push(fresh);
          return {
            model: "same",
            provider: "local",
            providers: [
              { slug: "local", name: "Local", models, authenticated: true },
              { slug: "absent", name: "Absent", models: ["same"], authenticated: false },
            ],
          };
        }
        case "profiles.list":
          return { profiles: [{ name: "default", is_default: true, ui_meta: metadata }] };
        case "profiles.configure":
          metadata = input.ui_meta;
          return { applied: { ui_meta: true } };
        case "config.set":
          assert.equal(input.key, "reasoning");
          assert.equal(typeof input.value, "string");
          effort = String(input.value);
          return {};
        default:
          throw new Error(method);
      }
    },
  });
  Object.assign(hub.api, {
    request: async (method: string, path: string, request: { body: unknown; profile: string }) => {
      assert.equal(method, "POST");
      assert.equal(path, "/api/model/set");
      assert.equal(request.profile, "default");
      writes.push(request.body);
      return { ok: true };
    },
  });
  return writes;
}

test("the helpers of a Bot get a model a connected service offers, or the Bot's own", async (t) => {
  const { db, owner, installations, roster } = await enrollmentFixture(t);
  const hub = await installations.resolve();
  catalog(hub, "left");
  const saved: Record<string, unknown> = {
    provider: "",
    model: "",
    base_url: "http://127.0.0.1:9/v1",
  };
  Object.assign(hub.api, {
    request: async (
      method: string,
      path: string,
      request: { body?: unknown; profile: string; schema: z.ZodType },
    ) => {
      assert.equal(path, "/api/config");
      assert.equal(request.profile, "default");
      if (method === "GET") return request.schema.parse({ delegation: { ...saved } });
      const { config } = request.body as { config: { delegation: typeof saved } };
      Object.assign(saved, config.delegation);
      return { ok: true };
    },
  });
  const [bot] = await roster();
  assert.ok(bot);
  const as = {
    context: {
      db,
      installations,
      hermes: installations.resolve,
      session: owner,
      trustedOrigins: [],
    },
  };
  const helpers = () => call(appRouter.models.helpers, { botId: bot.id }, as);
  const set = (pick: { service: string; model: string } | null) =>
    call(appRouter.models.setHelpers, { botId: bot.id, pick }, as);
  const rest = { carryOn: false, budgeted: false };
  assert.deepEqual(await helpers(), { pick: null, ...rest });
  await set({ service: "local", model: "left" });
  assert.deepEqual<unknown>(saved, { provider: "local", model: "left", base_url: "" });
  for (const pick of [
    { service: "local", model: "gone" },
    { service: "absent", model: "same" },
  ])
    await assert.rejects(
      set(pick),
      (error: unknown) => error instanceof ORPCError && error.code === "CONFLICT",
    );
  assert.deepEqual(await helpers(), { pick: { service: "local", model: "left" }, ...rest });
  await set(null);
  assert.deepEqual<unknown>(saved, { provider: "", model: "", base_url: "" });

  // Nobody watches a run that goes on by itself, so only a Bot under a budget may have it.
  const carryOn = (on: boolean) =>
    call(appRouter.models.setHelpersCarryOn, { botId: bot.id, carryOn: on }, as);
  await assert.rejects(
    carryOn(true),
    (error: unknown) => error instanceof ORPCError && error.code === "CONFLICT",
  );
  assert.equal(saved.auto_resume, undefined);
  await db.insert(budgetRule).values({ id: `bot:${bot.id}`, limitCents: 500, warnPercent: 80 });
  assert.deepEqual(await carryOn(true), { carryOn: true });
  assert.equal(saved.auto_resume, true);
  assert.deepEqual(await helpers(), { pick: null, carryOn: true, budgeted: true });
});

test("a picker writes the verified home even for identical models, pins and profile names", async (t) => {
  const { db, owner, installations, connect, roster, second } = await enrollmentFixture(t);
  const local = catalog(await installations.resolve(), "left");
  const remote = catalog(second, "right", "new");
  const id = await installations.attachRemote(connect());
  const [a, b] = await roster();
  assert.ok(a && b);
  const as = {
    context: {
      db,
      installations,
      hermes: installations.resolve,
      session: owner,
      trustedOrigins: [],
    },
  };
  const options = (botId: string) => call(appRouter.models.options, { botId }, as);
  const models = async (botId: string) =>
    (await options(botId)).groups.flatMap((group) => group.models.map((model) => model.id));
  assert.deepEqual(await models(a.id), ["same", "left"]);
  assert.deepEqual(await models(b.id), ["same", "right"]);
  const pick = { botId: b.id, service: "local", model: "same" };
  for (const denied of [
    { ...pick, model: "left" },
    { ...pick, service: "absent" },
  ]) {
    await assert.rejects(
      call(appRouter.models.set, denied, as),
      (error: unknown) => error instanceof ORPCError && error.code === "CONFLICT",
    );
  }
  assert.deepEqual(remote, []);
  await call(appRouter.models.set, pick, as);
  assert.deepEqual(remote, [
    { scope: "main", provider: "local", model: "same", confirm_expensive_model: false },
  ]);
  await call(appRouter.models.pin, { ...pick, pinned: true }, as);
  await call(appRouter.models.setThinking, { botId: b.id, thinking: "deep" }, as);
  const left = await options(a.id);
  const right = await options(b.id);
  assert.deepEqual(left.pins, []);
  assert.deepEqual(right.pins, ["local::same"]);
  assert.equal(left.thinking, "auto");
  assert.equal(right.thinking, "deep");
  assert.equal(right.groups[0]?.models[0]?.price, null);
  const fresh = { ...pick, model: "new" };
  await call(appRouter.models.set, fresh, as);
  assert.deepEqual(remote[1], {
    scope: "main",
    provider: "local",
    model: "new",
    confirm_expensive_model: false,
  });
  await call(appRouter.models.pin, { ...fresh, pinned: true }, as);
  assert.ok((await options(b.id)).pins.includes("local::new"));
  await installations.disconnect(id);
  await assert.rejects(
    call(appRouter.models.set, pick, as),
    (error: unknown) => error instanceof ORPCError && error.code === "SERVICE_UNAVAILABLE",
  );
  assert.deepEqual(local, []);
  assert.equal(remote.length, 2);
});
