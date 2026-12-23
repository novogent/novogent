import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import type { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import type { Context } from "../context";
import { companyRouter } from "../routers/company";
import { computerRouter } from "../routers/computer";
import { requireApart } from "./apart";
import { currentAuthority } from "./delivery";
import { enrollmentFixture } from "./enrollment.fixtures";
import { tiePromptFiles } from "./files";
import { directoryOf } from "./identity";

const code = (expected: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === expected;

/** An owner whose Bot runs its commands over SSH, on a Hermes that answers the plugin's survey. */
async function workspace(t: TestContext) {
  const fixture = await enrollmentFixture(t);
  const home = mkdtempSync(join(tmpdir(), "novogent-work-place-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const survey = {
    bots: { default: { place: "ssh", commands: true, browser: false, gated: true } },
    machines: ["Build box"],
    proxy: false,
  };
  const hub = {
    install: { home },
    api: {
      request: async (
        _: string,
        path: string,
        options: { schema: { parse(v: unknown): unknown } },
      ) => {
        assert.equal(path, "/api/plugins/novogent/work-place/survey");
        return options.schema.parse(survey);
      },
    },
  } as unknown as HermesHub;
  const context: Context = {
    session: fixture.owner,
    db: fixture.db,
    installations: fixture.installations,
    trustedOrigins: [],
    hermes: async () => hub,
  };
  const [bot] = await fixture.roster();
  assert.ok(bot);
  const asBot: Context = {
    ...context,
    session: null,
    bot: { profile: bot.id, person: fixture.owner.user },
  };
  const file = () => JSON.parse(readFileSync(join(home, "novogent", "work-place.json"), "utf8"));
  const turnOn = async () => {
    const { digest } = await call(companyRouter.workPlaceEffect, undefined, { context });
    return call(companyRouter.setWorkPlace, { value: "one", digest }, { context });
  };
  return { ...fixture, hub, survey, context, asBot, bot, file, turnOn };
}

test("an owner turns the rule on from the preview they saw, and undoing that turns it off", async (t) => {
  const { context, bot, survey, file, turnOn } = await workspace(t);
  const seen = await call(companyRouter.workPlaceEffect, undefined, { context });
  assert.deepEqual(seen.stops.places, [{ botId: bot.id, name: bot.name, place: "ssh" }]);
  assert.deepEqual(seen.stops.machines, ["Build box"]);

  survey.bots.default.browser = true;
  const stale = { value: "one" as const, digest: seen.digest };
  await assert.rejects(call(companyRouter.setWorkPlace, stale, { context }), code("CONFLICT"));
  assert.equal((await call(companyRouter.workPlace, undefined, { context })).value, "people");

  const { rule, delivered } = await turnOn();
  assert.deepEqual([rule.value, rule.updatedBy, delivered], ["one", "Owner", true]);
  assert.deepEqual(file(), { value: "one" });

  const [change] = (await call(companyRouter.audit, {}, { context })).entries;
  assert.ok(change?.subject === "workPlace" && change.undoable);
  assert.deepEqual([change.before, change.after], ["people", "one"]);
  await call(companyRouter.undo, { id: change.id }, { context });
  assert.deepEqual(file(), { value: "people" });
  const [undone] = (await call(companyRouter.audit, {}, { context })).entries;
  assert.ok(undone && !undone.undoable, "turning it on again needs the preview");
  await assert.rejects(
    call(companyRouter.undo, { id: undone.id }, { context }),
    code("NOT_UNDOABLE"),
  );
});

test("no Bot reads the preview, changes the rule or undoes a change of it", async (t) => {
  const { context, asBot, turnOn } = await workspace(t);
  const own = code("NEEDS_OWN_DEVICE");
  await assert.rejects(call(companyRouter.workPlaceEffect, undefined, { context: asBot }), own);
  await turnOn();
  await assert.rejects(
    call(companyRouter.setWorkPlace, { value: "people" }, { context: asBot }),
    own,
  );
  const [change] = (await call(companyRouter.audit, {}, { context })).entries;
  assert.ok(change);
  await assert.rejects(call(companyRouter.undo, { id: change.id }, { context: asBot }), own);
  assert.equal((await call(companyRouter.workPlace, undefined, { context: asBot })).value, "one");
});

test("a Hermes another server holds leaves the rule as it was", async (t) => {
  const { context, hub, turnOn } = await workspace(t);
  tiePromptFiles(hub, () => false);
  await assert.rejects(turnOn(), code("NOT_DELIVERED"));
  assert.equal((await call(companyRouter.workPlace, undefined, { context })).value, "people");
});

test("the rule refuses another place, a new pairing and all work on a paired computer", async (t) => {
  const { db, context, bot, authority, enter, connect, issue, turnOn } = await workspace(t);
  const link = connect();
  const id = await enter(link, {
    credential: randomBytes(32).toString("base64url"),
    address: "Studio",
    grant: await issue(),
  });
  await authority.admit(id, link);
  const [away] = (await directoryOf(db).refresh(id, link, link.signal)).bots;
  assert.ok(away);
  await requireApart(context, away.botId);

  const { stops } = await call(companyRouter.workPlaceEffect, undefined, { context });
  assert.deepEqual(
    stops.paired.map((each) => each.botId),
    [away.botId],
  );
  const outstanding = await issue(id);
  await turnOn();

  const only = code("OWN_COMPUTER_ONLY");
  await assert.rejects(requireApart(context, away.botId), only);
  await requireApart(context, bot.id);
  assert.equal(await currentAuthority(context, away.botId, "any"), false);
  await assert.rejects(issue(), only);
  await assert.rejects(
    enter(connect(), {
      credential: randomBytes(32).toString("base64url"),
      address: "Studio",
      grant: outstanding,
    }),
    only,
  );
  await assert.rejects(
    call(computerRouter.setCommandPlace, { botId: bot.id, place: "ssh" }, { context }),
    only,
  );
});
