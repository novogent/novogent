import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { createDb } from "@novogent/db";
import { botBinding, hermesInstallation } from "@novogent/db/schema/installations";
import { createTestDatabase } from "@novogent/db/testing";
import type { DiscoveredHome } from "@novogent/hermes";
import { eq, isNull } from "drizzle-orm";

import { BindingError, BotDirectory } from "./bindings";

function setup(t: TestContext) {
  const store = createTestDatabase();
  t.after(() => store.close());
  return { ...store, directory: new BotDirectory(store.db) };
}

function home(identity: string) {
  const roster: DiscoveredHome = {
    identity: identity.repeat(32),
    profiles: [
      { profile: { name: "default" }, proof: "root", previousNames: [] },
      { profile: { name: "ada" }, proof: "first", previousNames: [] },
    ],
  };
  return { roster, discover: async () => roster };
}

const reason = (expected: BindingError["reason"]) => (error: unknown) =>
  error instanceof BindingError && error.reason === expected;

test("concurrent discovery and reopening keep one main and distinct namesakes", async (t) => {
  const { directory, db, url } = setup(t);
  const a = home("a");
  const b = home("b");
  const [first, again] = await Promise.all([directory.primary(a), directory.primary(a)]);
  assert.deepEqual(first, again);
  for (const { botId } of first.bots) {
    assert.equal(encodeURIComponent(botId), botId);
    assert.doesNotMatch(botId, /\.[a-z0-9]+$/i);
  }
  const second = await directory.enroll(b);
  await assert.rejects(directory.enroll(b), reason("duplicate"));
  await assert.rejects(directory.primary(b), reason("mismatch"));
  const [left, right] = await Promise.all([
    directory.refresh(first.installationId, a),
    directory.refresh(second.installationId, b),
  ]);
  assert.equal(new Set([...left.bots, ...right.bots].map((bot) => bot.botId)).size, 4);
  const active = await db.select().from(botBinding).where(isNull(botBinding.retiredAt));
  assert.equal(active.length, 4);
  assert.deepEqual(
    active.filter((row) => row.main).map((row) => row.botId),
    [left.bots[0]?.botId],
  );
  const reopened = createDb({ DATABASE_URL: url });
  t.after(() => reopened.$client.close());
  const restored = new BotDirectory(reopened);
  assert.deepEqual(await restored.primary(a), first);
  assert.deepEqual(await restored.refresh(second.installationId, b), second);
  const [entry] = active;
  assert.ok(entry);
  await assert.rejects(
    db
      .insert(botBinding)
      .values({ ...entry, id: "another", botId: "another", proof: "another", main: false }),
    (error: unknown) =>
      error instanceof Error &&
      error.cause instanceof Error &&
      /UNIQUE constraint failed: bot_binding\.installation_id, bot_binding\.profile/.test(
        error.cause.message,
      ),
  );
});

test("only a move with both proofs keeps the Bot and its closed interval", async (t) => {
  const { directory, db } = setup(t);
  const a = home("a");
  const {
    bots: [, bot],
  } = await directory.primary(a);
  assert.ok(bot);
  a.roster.profiles.splice(
    1,
    1,
    { profile: { name: "bora" }, previousNames: ["ada"], proof: "first" },
    { profile: { name: "ada" }, previousNames: [], proof: "other" },
  );
  const moved = await directory.resolve(bot.botId, async () => a);
  assert.equal(moved.profile.name, "bora");
  const history = await db.select().from(botBinding).where(eq(botBinding.botId, bot.botId));
  assert.equal(history.length, 2);
  assert.ok(history.find((row) => row.profile === "ada")?.retiredAt);
  a.roster.profiles.splice(1, 1, {
    profile: { name: "unproven" },
    previousNames: [],
    proof: "first",
  });
  await assert.rejects(
    directory.resolve(bot.botId, async () => a),
    reason("removed"),
  );
});

test("offline, foreign and revoked homes never take ownership of an old link", async (t) => {
  const { directory, db } = setup(t);
  const a = home("a");
  const b = home("b");
  await directory.primary(a);
  const {
    installationId,
    bots: [, bot],
  } = await directory.enroll(b);
  assert.ok(bot);
  const unexpected = t.mock.fn(async () => a);
  await assert.rejects(directory.resolve("ada", unexpected), reason("unknown"));
  await assert.rejects(
    directory.resolve(bot.botId, async () => null),
    reason("unreachable"),
  );
  await assert.rejects(
    directory.resolve(bot.botId, async () => a),
    reason("mismatch"),
  );
  assert.deepEqual(await directory.resolve(bot.botId, async () => b), bot);
  b.roster.profiles.pop();
  await directory.refresh(installationId, b);
  b.roster.profiles.push({ profile: { name: "ada" }, previousNames: [], proof: "first" });
  const {
    bots: [, replacement],
  } = await directory.refresh(installationId, b);
  assert.ok(replacement);
  assert.notEqual(replacement.botId, bot.botId);
  await assert.rejects(directory.resolve(bot.botId, unexpected), reason("removed"));
  await db
    .update(hermesInstallation)
    .set({ revokedAt: new Date() })
    .where(eq(hermesInstallation.id, installationId));
  await assert.rejects(directory.resolve(replacement.botId, unexpected), reason("removed"));
  assert.equal(unexpected.mock.callCount(), 0);
});

test("replacement between snapshots never inherits a Bot and a copied root cannot replace the main Bot", async (t) => {
  const { directory } = setup(t);
  const a = home("a");
  const {
    bots: [main, original],
  } = await directory.primary(a);
  assert.ok(original && main);
  a.roster.profiles.splice(1, 1, {
    profile: { name: "ada" },
    previousNames: ["ada"],
    proof: "fresh",
  });
  await assert.rejects(
    directory.resolve(original.botId, async () => a),
    reason("removed"),
  );
  a.roster.profiles.splice(0, 1, {
    profile: { name: "default" },
    previousNames: [],
    proof: "copied",
  });
  await assert.rejects(directory.primary(a), reason("mismatch"));
  assert.deepEqual(await directory.resolve(main.botId, async () => home("a")), main);
});
