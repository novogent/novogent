import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { createDb } from "@novogent/db";
import { UNBOUND_BOT } from "@novogent/db/binding-schema";
import { botBinding, hermesDirectory, hermesInstallation } from "@novogent/db/schema/installations";
import { orgMember } from "@novogent/db/schema/organization";
import { createTestDatabase } from "@novogent/db/testing";
import type { DiscoveredHome } from "@novogent/hermes";
import { eq, isNull } from "drizzle-orm";

import { BindingError, BotDirectory, savedRoster, type BoundProfile } from "./bindings";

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

const readTarget = async (_home: unknown, target: BoundProfile) => target;

const reason = (expected: BindingError["reason"]) => (error: unknown) =>
  error instanceof BindingError && error.reason === expected;

test("the offline directory keeps only verified public fields and follows binding changes", async (t) => {
  const { db, url, directory } = setup(t);
  const a = home("a");
  const member = a.roster.profiles[1];
  assert.ok(member);
  member.profile = {
    ...member.profile,
    provider: "unused",
    display_name: "Editor",
    ui_meta: { "hermes-bots": { title: "Copy", extra: "unused" }, other: "unused" },
  };
  const { installationId, bots } = await directory.primary(a);
  const reopened = createDb({ DATABASE_URL: url });
  t.after(() => reopened.$client.close());
  const view = await savedRoster(reopened, installationId);
  assert.equal(view?.bots[1]?.botId, bots[1]?.botId);
  assert.deepEqual(view?.bots[1]?.profile, {
    name: "ada",
    display_name: "Editor",
    ui_meta: { "hermes-bots": { title: "Copy" } },
  });
  const [stored] = await db.select().from(hermesDirectory);
  assert.ok(stored && !JSON.stringify(stored.members).includes("unused"));
  member.profile.description = "Drafts";
  await directory.refresh(installationId, a);
  assert.equal(
    (await savedRoster(reopened, installationId))?.bots[1]?.profile.description,
    "Drafts",
  );
  member.proof = "replacement";
  const updated = await directory.refresh(installationId, a);
  assert.notEqual(updated.bots[1]?.botId, bots[1]?.botId);
  assert.equal(
    (await savedRoster(reopened, installationId))?.bots[1]?.botId,
    updated.bots[1]?.botId,
  );
  await db
    .update(hermesDirectory)
    .set({ members: stored.members })
    .where(eq(hermesDirectory.installationId, installationId));
  assert.equal(await savedRoster(reopened, installationId), null);
  await directory.refresh(installationId, a);
  await db
    .update(hermesInstallation)
    .set({ revokedAt: new Date() })
    .where(eq(hermesInstallation.id, installationId));
  assert.equal(await savedRoster(reopened, installationId), null);
});

test("first discovery cannot assign existing organization records to a namesake", async (t) => {
  const { directory, db } = setup(t);
  await db.insert(orgMember).values({ id: "bot:ada" });
  await assert.rejects(directory.primary(home("a")), reason("unbound"));
  assert.deepEqual(await db.select().from(hermesInstallation), []);
  assert.deepEqual(await db.select().from(botBinding), []);
});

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

test("refreshing an unchanged roster leaves SQLite's write lock to company edits", async (t) => {
  const { directory, db } = setup(t);
  const a = home("a");
  const current = await directory.primary(a);
  await db.transaction(
    async () => {
      assert.deepEqual(await directory.refresh(current.installationId, a), current);
    },
    { behavior: "immediate" },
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
  const moved = await directory.run(bot.botId, async () => a, readTarget);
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
    directory.run(bot.botId, async () => a, readTarget),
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
  await assert.rejects(directory.run("ada", unexpected, readTarget), reason("unknown"));
  await assert.rejects(
    directory.run(bot.botId, async () => null, readTarget),
    reason("unreachable"),
  );
  await assert.rejects(
    directory.run(bot.botId, async () => a, readTarget),
    reason("mismatch"),
  );
  assert.deepEqual(await directory.run(bot.botId, async () => b, readTarget), bot);
  await db.insert(orgMember).values({ id: `bot:${bot.botId}` });
  b.roster.profiles.pop();
  await directory.refresh(installationId, b);
  b.roster.profiles.push({ profile: { name: "ada" }, previousNames: [], proof: "first" });
  const {
    bots: [, replacement],
  } = await directory.refresh(installationId, b);
  assert.ok(replacement);
  assert.notEqual(replacement.botId, bot.botId);
  assert.equal((await db.select().from(orgMember))[0]?.id, `bot:${bot.botId}`);
  assert.equal(await db.get(UNBOUND_BOT), undefined);
  await assert.rejects(directory.run(bot.botId, unexpected, readTarget), reason("removed"));
  await db
    .update(hermesInstallation)
    .set({ revokedAt: new Date() })
    .where(eq(hermesInstallation.id, installationId));
  await assert.rejects(directory.run(replacement.botId, unexpected, readTarget), reason("removed"));
  assert.equal(unexpected.mock.callCount(), 0);
});

test("a reply belongs to the exact binding that ran it, even across a proven rename", async (t) => {
  const { directory } = setup(t);
  const a = home("a");
  const {
    bots: [, bot],
  } = await directory.primary(a);
  assert.ok(bot);
  const connect = t.mock.fn(async () => a);
  const execute = t.mock.fn(async (host: typeof a, target: BoundProfile) => {
    assert.equal(host, a);
    assert.deepEqual(target, bot);
    a.roster.profiles.splice(1, 1, {
      profile: { name: "bora" },
      previousNames: ["ada"],
      proof: "first",
    });
    const {
      bots: [, moved],
    } = await directory.primary(a);
    assert.equal(moved?.botId, target.botId);
    assert.notEqual(moved?.bindingId, target.bindingId);
    return "late";
  });
  await assert.rejects(directory.run(bot.botId, connect, execute), reason("changed"));
  assert.equal(connect.mock.callCount(), 1);
  assert.equal(execute.mock.callCount(), 1);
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
    directory.run(original.botId, async () => a, readTarget),
    reason("removed"),
  );
  a.roster.profiles.splice(0, 1, {
    profile: { name: "default" },
    previousNames: [],
    proof: "copied",
  });
  await assert.rejects(directory.primary(a), reason("mismatch"));
  assert.deepEqual(await directory.run(main.botId, async () => home("a"), readTarget), main);
});
