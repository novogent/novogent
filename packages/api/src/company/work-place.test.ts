import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { HERMES_MIN_VERSION } from "@novogent/hermes/install";
import { call, ORPCError } from "@orpc/server";

import type { Context } from "../context";
import { companyRouter } from "../routers/company";
import { computerRouter } from "../routers/computer";
import { requireApart } from "./apart";
import { currentAuthority } from "./delivery";
import { enrollmentFixture } from "./enrollment.fixtures";
import { tiePromptFiles } from "./files";
import { directoryOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { startCompany } from "./start";
import {
  keepWorkPlace,
  requireOwnPlace,
  standingWorkPlace,
  turnOffWorkPlace,
  turnOnWorkPlace,
} from "./work-place";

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
  return { ...fixture, home, hub, survey, context, asBot, bot, file, turnOn };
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
  assert.equal(file().value, "one");

  const [change] = (await call(companyRouter.audit, {}, { context })).entries;
  assert.ok(change?.subject === "workPlace" && change.undoable);
  assert.deepEqual([change.before, change.after], ["people", "one"]);
  await call(companyRouter.undo, { id: change.id }, { context });
  assert.deepEqual(file(), { value: "people", by: {} });
  const [undone] = (await call(companyRouter.audit, {}, { context })).entries;
  assert.ok(undone && !undone.undoable, "turning it on again needs the preview");
  await assert.rejects(
    call(companyRouter.undo, { id: undone.id }, { context }),
    code("NOT_UNDOABLE"),
  );
});

test("keeping Bots off people's computers needs no preview, and stops nothing else", async (t) => {
  const { db, context, file, turnOn } = await workspace(t);
  const set = (value: "workspace" | "people") =>
    call(companyRouter.setWorkPlace, { value }, { context });
  const latest = async () => {
    const [entry] = (await call(companyRouter.audit, {}, { context })).entries;
    assert.ok(entry?.subject === "workPlace");
    return entry;
  };
  const { rule } = await set("workspace");
  assert.deepEqual([rule.value, rule.onHermes, file().value], ["workspace", true, "workspace"]);
  await requireOwnPlace(db, "ssh");
  assert.ok((await latest()).undoable);
  await turnOn();
  await assert.rejects(requireOwnPlace(db, "ssh"), code("OWN_COMPUTER_ONLY"));
  assert.ok(!(await latest()).undoable, "an undo would set the other rule");
  await set("workspace");
  assert.equal(file().value, "workspace");
  await call(companyRouter.setWorkPlace, { value: "people" }, { context });
  assert.equal(file().value, "people");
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

/** Another Novogent on the same Hermes home, with a database of its own, that takes the channel. */
async function another(t: TestContext, home: string) {
  const store = createTestDatabase();
  const hub = new HermesHub({
    install: { home, bin: "unused", agentDir: "unused", version: HERMES_MIN_VERSION },
  });
  await bindTestProfiles(store.db, hub, ["default"]);
  t.after(async () => {
    await hub.close();
    store.close();
  });
  const open = async () => {
    const lines: string[] = [];
    const layer = startCompany({
      db: store.db,
      hermes: async () => hub,
      port: 5790,
      takeChannel: true,
      log: (line) => lines.push(line),
    });
    while (!layer.channel()) await new Promise((resolve) => setImmediate(resolve));
    await layer.channel()?.check();
    return { lines, layer };
  };
  const start = async () => {
    const { lines, layer } = await open();
    await layer.stop();
    // The channel closed with the layer; the tests go on as if this server still held it.
    tiePromptFiles(hub, () => true);
    return lines;
  };
  return { db: store.db, hub, open, start };
}

test("a server that starts ends no rule but its own, and an owner may end another's", async (t) => {
  const { db, home, hub, context, file, turnOn } = await workspace(t);
  await turnOn();
  const other = await another(t, home);
  const lines = await other.start();
  assert.equal(file().value, "one");
  assert.ok(lines.some((line) => line.includes("was left in place")));

  // The second installation turns its own on and off; the first one's outlasts both.
  const [first = ""] = Object.keys(file().by);
  const system = { kind: "system", id: null } as const;
  const theirs = { db: other.db, hermes: async () => other.hub };
  const { stops: none } = await call(companyRouter.workPlaceEffect, undefined, { context });
  await turnOnWorkPlace(theirs, system, "one", none);
  assert.equal(Object.keys(file().by).length, 2);
  assert.equal(await turnOffWorkPlace(theirs, system), true);
  assert.deepEqual(file(), { value: "one", by: { [first]: "one" } });
  assert.equal((await standingWorkPlace(theirs)).others, "one");
  const ours = { db, hermes: async () => hub };
  assert.equal((await standingWorkPlace(ours)).others, null);

  // The strictest of them holds, whichever came last.
  await turnOnWorkPlace(theirs, system, "workspace");
  assert.equal(file().value, "one");
  assert.deepEqual(Object.values(file().by).toSorted(), ["one", "workspace"]);
  assert.equal((await standingWorkPlace(ours)).others, "workspace");
  await turnOffWorkPlace(theirs, system);

  // An end that never reached Hermes still gets through when its server takes the channel.
  await turnOnWorkPlace(theirs, system, "one", none);
  const gone = { db: other.db, hermes: () => Promise.reject(new Error("away")) };
  assert.equal(await turnOffWorkPlace(gone, system), false);
  assert.equal(Object.keys(file().by).length, 2);
  await other.start();
  assert.deepEqual(file(), { value: "one", by: { [first]: "one" } });

  // A file that says no installation, or cannot be read, counts as somebody else's.
  await turnOffWorkPlace({ db, hermes: async () => hub }, system);
  for (const left of ['{"value":"one"}', "{"]) {
    writeFileSync(join(home, "novogent", "work-place.json"), left);
    await other.start();
    assert.equal(file().value, "one");
    const seen = await call(companyRouter.workPlace, undefined, { context });
    assert.deepEqual([seen.value, seen.others], ["people", "one"]);
  }
  const lift = { value: "people", others: true } as const;
  const { rule } = await call(companyRouter.setWorkPlace, lift, { context });
  assert.deepEqual(
    [rule.value, rule.others, file()],
    ["people", null, { value: "people", by: {} }],
  );
  const [change] = (await call(companyRouter.audit, {}, { context })).entries;
  assert.ok(change?.subject === "workPlace" && !change.undoable);
  assert.deepEqual([change.before, change.after], ["one", "people"]);
});

test("a rule Hermes no longer has never reads as held, and the server with the channel puts it back", async (t) => {
  const { home, context, file } = await workspace(t);
  const other = await another(t, home);
  await other.start();
  const theirs = { db: other.db, hermes: async () => other.hub };
  const { stops: none } = await call(companyRouter.workPlaceEffect, undefined, { context });
  await turnOnWorkPlace(theirs, { kind: "system", id: null }, "one", none);
  const seen = async (from = theirs) => {
    const { value, onHermes, others } = await standingWorkPlace(from);
    return [value, onHermes, others];
  };
  assert.deepEqual(await seen(), ["one", true, null]);

  // The first installation holds the channel, and its owner removes every rule.
  tiePromptFiles(other.hub, () => false);
  const lift = { value: "people", others: true } as const;
  await call(companyRouter.setWorkPlace, lift, { context });
  assert.deepEqual(await seen(), ["one", false, null]);
  assert.equal(await keepWorkPlace(other.db, other.hub), false);
  assert.deepEqual(file(), { value: "people", by: {} }, "only the server with the channel writes");
  const away = { db: other.db, hermes: () => Promise.reject(new Error("away")) };
  assert.deepEqual(await seen(away), ["one", null, null]);

  // Once the second takes the channel its rule is back, and it outlasts a lost file.
  const { layer, lines } = await other.open();
  t.after(() => layer.stop());
  assert.deepEqual(await seen(), ["one", true, null]);
  lines.length = 0;
  rmSync(join(home, "novogent", "work-place.json"));
  assert.deepEqual(await seen(), ["one", false, null]);
  await layer.channel()?.check();
  assert.deepEqual(await seen(), ["one", true, null]);
  assert.ok(lines.some((line) => line.includes("has it again")));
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
