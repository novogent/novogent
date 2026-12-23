import assert from "node:assert/strict";
import { test } from "node:test";

import { accessRecord, BOT_ACCESS, firstWithBot, NO_RIGHTS } from "@novogent/auth/bot-access";
import { auditEntry } from "@novogent/db/schema/company";
import { channelOwner } from "@novogent/db/schema/routines";
import { apart } from "@novogent/hermes";
import { call } from "@orpc/server";
import { eq } from "drizzle-orm";

import { Access } from "../access/access";
import { testAccess, testGrant, testPerson } from "../access/access.fixtures";
import { mayWatch, requireScreen } from "../access/reach";
import type { Person } from "../context";
import { appRouter } from "../routers";
import { listAudit } from "./audit";
import { NotKeptApart, requireApart } from "./apart";
import { enrollmentFixture } from "./enrollment.fixtures";

const TALKS = { ...NO_RIGHTS, message: true };

test("a turn waits until the Bot's Hermes holds what an owner turned off in conversations", async (t) => {
  const { db, owner, installations, roster } = await enrollmentFixture(t);
  const hub = await installations.resolve();
  const [bot] = await roster();
  assert.ok(bot);
  const source = { db, installations, hermes: installations.resolve };
  const context = { ...source, session: owner, trustedOrigins: [] };
  let settings: unknown = {};
  let away = false;
  hub.api.request = async (method, _path, input) => {
    if (away) throw new Error("Hermes is away");
    if (method === "PUT") settings = (input.body as { config: unknown }).config;
    return input.schema.parse(method === "PUT" ? { ok: true } : settings);
  };
  const full = { computer: true, accounts: true, files: true };
  const { limits } = await call(
    appRouter.botAccess.setReach,
    { botId: bot.id, reach: { ...full, files: false }, expected: full },
    { context },
  );
  // A command reads any file, so the computer goes with the files.
  const reach = { computer: false, accounts: true, files: false };
  assert.deepEqual(limits, [{ botId: bot.id, reach }]);
  await requireApart(source, bot.id);
  assert.deepEqual(settings, {
    plugins: { entries: { novogent: { settings: { chat_reach: reach } } } },
  });
  assert.equal(await mayWatch(db, testAccess([bot.id]), bot.id), true, "a manager still watches");
  const talker = new Access({ id: "ada" } as Person, null, new Map([[bot.id, TALKS]]));
  await assert.rejects(requireScreen(db, talker, bot.id), { code: "FORBIDDEN" });

  const [entry] = (await listAudit(db, { limit: 1, subjects: ["botReach"] })).entries;
  assert.ok(entry);
  away = true;
  await call(appRouter.company.undo, { id: entry.id }, { context });
  await assert.rejects(requireApart(source, bot.id), NotKeptApart);
  await requireScreen(db, talker, bot.id);
});

test("a second person's turn waits until the Bot's Hermes keeps people apart", async (t) => {
  const { db, installations, roster } = await enrollmentFixture(t);
  const hub = await installations.resolve();
  const [bot] = await roster();
  assert.ok(bot);
  const source = { db, installations, hermes: installations.resolve };
  let asked = 0;
  hub.api.request = async () => {
    asked += 1;
    throw new Error("Hermes is away");
  };
  // The fixture's owner already works with the Bot.
  await testPerson(db, "mert");
  await testGrant(db, "mert", bot.id, "manage");
  await requireApart(source, bot.id);
  assert.equal(asked, 0, "managing puts no words in front of the Bot");

  await testGrant(db, "mert", bot.id, "message");
  await assert.rejects(requireApart(source, bot.id), NotKeptApart);
  assert.ok(asked > 0);

  const config = {
    memory: { memory_enabled: false, user_profile_enabled: false },
    auxiliary: { background_review: { enabled: false } },
    plugins: { entries: { novogent: { settings: { kept_apart: "on" } } } },
  };
  hub.api.request = async (_method, _path, input) => input.schema.parse(config);
  assert.equal(await apart.isKeptApart(hub.api, "default"), true);
  await requireApart(source, bot.id);
});

test("the notes of a Bot belong to who had it first, and to nobody when the server gave it to several", async (t) => {
  const { db, roster } = await enrollmentFixture(t);
  const [bot] = await roster();
  assert.ok(bot);
  const botId = "b~made-later";
  const give = (userId: string, at: number, actorKind: "person" | "system" = "person") =>
    db.insert(auditEntry).values({
      id: `${userId}-${at}`,
      at: new Date(at),
      actorKind,
      subject: BOT_ACCESS,
      subjectId: accessRecord(botId, userId),
      after: TALKS,
    });
  assert.equal(await firstWithBot(db, botId), null);
  await give("ada", 1_000);
  await give("mert", 2_000);
  await give("ada", 3_000);
  assert.equal(await firstWithBot(db, botId), "ada");
  await db.delete(auditEntry).where(eq(auditEntry.subjectId, accessRecord(botId, "mert")));
  await give("mert", 2_000, "system");
  assert.equal(await firstWithBot(db, botId), null, "any of them may have used it before");
});

test("a Bot handed from one person to another is kept apart, and one given back is not", async (t) => {
  const { db, owner, installations, roster } = await enrollmentFixture(t);
  const hub = await installations.resolve();
  const [bot] = await roster();
  assert.ok(bot);
  const source = { db, installations, hermes: installations.resolve };
  hub.api.request = async () => {
    throw new Error("Hermes is away");
  };
  await testGrant(db, owner.user.id, bot.id);
  await testGrant(db, owner.user.id, bot.id, "message");
  await requireApart(source, bot.id);
  // Somebody let in through a messaging app is a second person too.
  await assert.rejects(requireApart(source, bot.id, { outsiders: true }), NotKeptApart);
  await db
    .insert(channelOwner)
    .values({ botId: bot.id, platform: "telegram", digest: "receiving account" });
  await assert.rejects(requireApart(source, bot.id), NotKeptApart);
  await db.delete(channelOwner);
  await requireApart(source, bot.id);

  await testGrant(db, owner.user.id, bot.id);
  await testPerson(db, "mert");
  await testGrant(db, "mert", bot.id, "message");
  await assert.rejects(requireApart(source, bot.id), NotKeptApart);
});
