import assert from "node:assert/strict";
import { test } from "node:test";

import { templates } from "@novogent/hermes";
import { call } from "@orpc/server";

import { enrollmentFixture } from "../company/enrollment.fixtures";
import { templateDigest } from "../company/template-actions";
import { templatesRouter } from "../routers/templates";
import { installTemplateInputSchema } from "../schemas/templates";
import { sharedTemplate } from "./shares";

test("namesake Bots share their own snapshots and a stopped link stays closed while its home is offline", async (t) => {
  const { db, owner, installations, connect, roster, second } = await enrollmentFixture(t);
  const primary = await installations.resolve();
  const home = await installations.attachRemote(connect());
  const [a, b] = await roster();
  assert.ok(a && b && a.id !== b.id && a.profileName === b.profileName);
  const context = {
    db,
    installations,
    hermes: installations.resolve,
    session: owner,
    trustedOrigins: [],
  };
  const state = { soul: "Studio" };
  for (const [hub, label] of [
    [primary, "Office"],
    [second, "Studio"],
  ] as const) {
    hub.bot("default").call = async (method, params, schema) => {
      assert.equal(method, "profiles.describe");
      assert.deepEqual(params, { name: "default" });
      return schema.parse({ soul: hub === second ? state.soul : label });
    };
    hub.api.request = async (method, path, input) => {
      assert.equal(method, "GET");
      if (path === "/api/cron/jobs") {
        assert.deepEqual(input.query, { profile: "default" });
        return input.schema.parse([
          {
            profile: "default",
            id: "brief",
            name: label,
            prompt: "Write a digest in one line.",
            deliver: "excluded",
          },
          { profile: "other", id: "extra", name: "excluded" },
        ]);
      }
      if (path === "/api/config") return input.schema.parse({});
      if (path === "/api/skills") return input.schema.parse([]);
      if (path === "/api/learning/graph") return input.schema.parse({ nodes: [], memory: [] });
      throw new Error("Unexpected request");
    };
  }
  const choice = { instructions: true, skills: [], routines: ["brief"] };
  for (const [bot, label] of [
    [a, "Office"],
    [b, "Studio"],
  ] as const) {
    const value = await call(templatesRouter.sources, { botId: bot.id }, { context });
    assert.deepEqual(value.routines, [{ id: "brief", name: label, schedule: null }]);
  }
  const share = (botId: string) => call(templatesRouter.share, { botId, ...choice }, { context });
  const here = await share(a.id);
  const there = await share(b.id);
  assert.deepEqual(there.share.routines, ["Studio"]);
  assert.equal(there.share.botId, b.id);
  state.soul = "Studio. Write to books@kuzey.com.tr. password: ask the owner";
  await assert.rejects(share(b.id), { code: "DETAILS_UNDECIDED" });
  const finds = await call(templatesRouter.review, { botId: b.id, ...choice }, { context });
  assert.deepEqual(
    finds.map(({ kind }) => kind),
    ["email", "looksLikeKey"],
  );
  const reviewed = await call(
    templatesRouter.share,
    {
      botId: b.id,
      ...choice,
      details: finds.map(({ id, kind }) => ({
        id,
        replacement: kind === "email" ? "[email]" : null,
      })),
    },
    { context },
  );
  assert.deepEqual(reviewed.share.replaced, [{ kind: "email", count: 1 }]);
  const copy = await sharedTemplate(db, reviewed.token);
  assert.equal(
    templates.readTemplate(copy?.files ?? []).instructions,
    "Studio. Write to [email]. password: ask the owner",
  );
  await call(templatesRouter.stop, { id: reviewed.share.id }, { context });
  await assert.rejects(
    call(templatesRouter.share, { botId: b.id, ...choice, routines: ["extra"] }, { context }),
    { code: "UNKNOWN_PART" },
  );
  await installations.disconnect(home);
  await assert.rejects(share(b.id), { code: "SERVICE_UNAVAILABLE" });
  const files = (await sharedTemplate(db, there.token))?.files;
  assert.ok(files);
  assert.ok(!JSON.stringify(files).includes("excluded"));
  assert.equal(templates.readTemplate(files).instructions, "Studio");
  assert.deepEqual(await call(templatesRouter.shares, { botId: b.id }, { context }), [there.share]);
  assert.deepEqual(await call(templatesRouter.stop, { id: there.share.id }, { context }), {
    stopped: true,
  });
  assert.equal(await sharedTemplate(db, there.token), null);
  const remaining = (await sharedTemplate(db, here.token))?.files;
  assert.ok(remaining);
  assert.equal(templates.readTemplate(remaining).instructions, "Office");

  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ kind: "novogent-template", version: 1, files: remaining }),
  );
  const install = {
    ...choice,
    link: "https://example.test/api/templates/" + "x".repeat(43),
    digest: templateDigest(remaining),
    profileName: "reader",
    name: "Reader",
    role: "",
    hue: 90,
  };
  assert.equal(installTemplateInputSchema.safeParse(install).success, false);
  assert.equal(installTemplateInputSchema.safeParse({ ...install, home: "primary" }).success, true);
  await assert.rejects(call(templatesRouter.install, { ...install, home }, { context }), {
    code: "SERVICE_UNAVAILABLE",
  });
});
