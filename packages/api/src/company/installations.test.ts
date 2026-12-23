import { templateCatalog } from "../templates/catalog";
import { planTargets, bindingKey, homeKey } from "../templates/placement";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub, type DiscoveredHome } from "@novogent/hermes";
import { HERMES_MIN_VERSION } from "@novogent/hermes/install";
import { call } from "@orpc/server";

import { testPerson } from "../access/access.fixtures";
import { appRouter } from "../routers/index";
import { enrollmentFixture } from "./enrollment.fixtures";
import { tiePromptFiles } from "./files";
import { OrganizationDesk, organizationDesk } from "./organization";
import { BindingError } from "./bindings";
import { botIdOf, installationOf } from "./identity";
import { CompanyHermes } from "./installations";

function home(key: string, version = HERMES_MIN_VERSION) {
  const hub = new HermesHub({
    install: { home: key, bin: "unused", agentDir: "unused", version },
  });
  const roster: DiscoveredHome = {
    identity: key.repeat(32),
    profiles: ["default", "ada"].map((name) => ({
      profile: { name, is_default: name === "default" },
      previousNames: [],
      proof: name,
    })),
  };
  tiePromptFiles(hub, () => false);
  hub.discover = async () => roster;
  return hub;
}

async function setup(t: TestContext) {
  const store = createTestDatabase();
  const first = home("a");
  const second = home("b");
  const company = new CompanyHermes(store.db, async () => first);
  t.after(async () => {
    await company.close();
    store.close();
  });
  const id = await company.attach(async () => second);
  const a = botIdOf(first, "ada");
  const b = botIdOf(second, "ada");
  const context = {
    db: store.db,
    session: await testPerson(store.db, "owner", { owner: true }),
    trustedOrigins: [],
    hermes: company.resolve,
    installations: company,
  };
  const list = () => call(appRouter.bots.list, undefined, { context });
  return { company, first, second, id, a, b, list, context };
}

const reason = (expected: BindingError["reason"]) => (error: unknown) =>
  error instanceof BindingError && error.reason === expected;

test("a plan resumes a pinned role only on its recorded installation", async (t) => {
  const { company, context, id, a, b } = await setup(t);
  const agency = templateCatalog().company("agency", "en")?.plan;
  assert.ok(agency?.bots[0]);
  const plan = { ...agency, bots: [{ ...agency.bots[0], id: "ada" }] };
  const role = async (done: string[], homes: Record<string, string>) =>
    (await planTargets(context, plan, done, homes)).roles[0];
  assert.equal((await role([], { ada: id }))?.issue, "profile");
  const pending = [homeKey("ada", id)];
  assert.equal((await role(pending, {}))?.botId, null);
  assert.equal((await role(pending, { ada: "primary" }))?.issue, "profile");
  const done = [...pending, bindingKey("ada", b)];
  assert.deepEqual(await role(done, {}), {
    id: "ada",
    botId: b,
    home: id,
    locked: true,
    issue: null,
  });
  assert.equal((await role([...pending, bindingKey("ada", a)], {}))?.issue, "missing");
  await company.disconnect(id);
  assert.equal((await role(done, {}))?.issue, "offline");
  assert.equal((await role(done, {}))?.botId, b);
});

test("the company roster groups namesakes by verified installation and preserves one main", async (t) => {
  const { company, first, second, a, b, list } = await setup(t);
  const bots = await list();
  assert.equal(bots.length, 4);
  assert.equal(bots.filter((bot) => bot.isDefault).length, 1);
  assert.deepEqual(
    bots.filter((bot) => bot.profileName === "ada").map((bot) => bot.id),
    [a, b],
  );
  assert.notEqual(a, b);
  assert.equal(await company.resolve(a), first);
  assert.equal(await company.resolve(b), second);
  await assert.rejects(company.resolve("ada"), reason("unknown"));
});

test("a call for a Bot whose profile is being renamed waits for it and reaches the same Bot", async (t) => {
  const { company, first, a } = await setup(t);
  const roster = await first.discover();
  t.mock.method(first, "settled", async (name: string) => {
    assert.equal(name, "ada");
    first.discover = async () => ({
      ...roster,
      profiles: roster.profiles.map((row) =>
        row.profile.name === "ada"
          ? { ...row, profile: { ...row.profile, name: "scout" }, previousNames: ["ada"] }
          : row,
      ),
    });
    return true;
  });
  assert.equal(await company.resolve(a), first);
  assert.equal(botIdOf(first, "scout"), a);
});

test("reconnect checks the installation and a missing home cannot empty the roster or borrow its peer", async (t) => {
  const { company, first, second, id, a, b, list } = await setup(t);
  const original = first.bot("ada");
  const retired = second.bot("ada");
  await company.disconnect(id);
  assert.ok(!second.isCurrent(retired));
  assert.ok(first.isCurrent(original));
  await assert.rejects(company.resolve(b), reason("unreachable"));
  const partial = await list();
  assert.equal(partial.length, 4);
  assert.equal(partial.find((bot) => bot.id === a)?.machine?.state, "online");
  const cached = partial.find((bot) => bot.id === b);
  assert.equal(cached?.machine?.id, id);
  assert.equal(cached?.machine?.state, "offline");
  assert.ok(cached?.machine?.lastSeenAt);
  assert.equal(await company.resolve(a), first);
  await assert.rejects(
    company.attach(async () => home("c"), id),
    reason("mismatch"),
  );
  await assert.rejects(
    company.attach(async () => home("b", "0.23.1"), id),
    reason("incompatible"),
  );
  const restored = home("b");
  assert.equal(await company.attach(async () => restored, id), id);
  assert.equal(await company.resolve(b), restored);
  assert.equal(installationOf(restored), id);
  assert.equal((await list()).filter((bot) => bot.id === b).length, 1);
  const discovered = await first.discover();
  first.discover = async () => ({
    ...discovered,
    profiles: discovered.profiles.filter((item) => item.profile.name !== "ada"),
  });
  await company.resolve();
  const after = await list();
  assert.deepEqual(
    after.filter((bot) => bot.profileName === "ada").map((bot) => bot.id),
    [b],
  );
  assert.equal(await company.resolve(b), restored);
  await company.close();
  assert.ok(!first.isCurrent(original));
  await assert.rejects(company.resolve(), reason("unreachable"));
  await assert.rejects(company.resolve(b), reason("unreachable"));
});

test("Organization keeps namesakes under separate leads when a home goes offline and returns", async (t) => {
  const { db, owner, installations, connect, roster } = await enrollmentFixture(t);
  const primary = await installations.resolve();
  tiePromptFiles(primary, () => false);
  const id = await installations.attachRemote(connect());
  const context = {
    db,
    session: owner,
    installations,
    hermes: installations.resolve,
    trustedOrigins: [],
  };
  const [first, second] = await roster();
  assert.ok(first && second && first.name === second.name && first.id !== second.id);
  const other = "other";
  await db.insert(user).values({ id: other, name: "Lead", email: "lead@example.test" });
  const one = `bot:${first.id}`,
    two = `bot:${second.id}`;
  const manager = `person:${owner.user.id}`;
  const set = (key: string, reportsTo: string) =>
    call(
      appRouter.organization.set,
      { key, reportsTo, keeps: key === one ? "Drafts" : "Reviews" },
      { context },
    );
  await set(one, manager);
  const moved = await set(two, "person:" + other);
  const desk = organizationDesk(context);
  await desk.settled();
  assert.equal(moved.botsRead, true);
  const lines = (chart: typeof moved) =>
    chart.members
      .filter((member) => member.kind === "bot")
      .map((m) => [m.key, m.reportsTo, m.keeps]);
  assert.deepEqual(lines(moved), [
    [one, manager, "Drafts"],
    [two, "person:" + other, "Reviews"],
  ]);
  await installations.disconnect(id);
  const offline = await call(appRouter.organization.chart, undefined, { context });
  assert.equal(offline.botsRead, false);
  assert.deepEqual(lines(offline), lines(moved));
  const reopened = new OrganizationDesk(db, installations.resolve, { installations });
  assert.deepEqual(lines(await reopened.chart(true)), lines(moved));
  const files = await reopened.promptFiles();
  assert.ok(files["directory.md"]?.includes(second.id));
  assert.ok(files["roles.json"]?.includes(second.id));
  await installations.attachRemote(connect(), id);
  const connected = await call(appRouter.organization.chart, undefined, { context });
  assert.equal(connected.botsRead, true);
  assert.deepEqual(lines(connected), lines(moved));
});

test("a second connector cannot reconcile an active home or the company's primary", async (t) => {
  const { company, first, second, id, a, b } = await setup(t);
  let connections = 0;
  let discoveries = 0;
  const connect = async () => {
    connections++;
    const replacement = home("a");
    const read = replacement.discover;
    replacement.discover = async () => {
      discoveries++;
      return read();
    };
    return replacement;
  };
  await assert.rejects(company.attach(connect, id), reason("duplicate"));
  assert.equal(connections, 0);
  await assert.rejects(company.attach(connect, installationOf(first)), reason("mismatch"));
  assert.equal(discoveries, 0);
  assert.equal(await company.resolve(a), first);
  assert.equal(await company.resolve(b), second);
});

test("disconnect cancels discovery before a late roster can retire a Bot", async (t) => {
  const { company, id, b } = await setup(t);
  await company.disconnect(id);
  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const candidate = home("b");
  const read = candidate.discover;
  candidate.discover = async () => {
    const roster = await read();
    started.resolve();
    await release.promise;
    return { ...roster, profiles: roster.profiles.slice(0, 1) };
  };
  const pending = company.attach(async () => candidate, id);
  await started.promise;
  await assert.rejects(
    company.attach(async () => home("b"), id),
    reason("duplicate"),
  );
  await company.disconnect(id);
  release.resolve();
  await assert.rejects(pending, reason("unreachable"));
  const restored = home("b");
  await company.attach(async () => restored, id);
  assert.equal(await company.resolve(b), restored);
});

test("draining a company stops reconnects before waiting for its workers", async (t) => {
  const { company, id, a } = await setup(t);
  await company.disconnect(id);
  const started = Promise.withResolvers<void>();
  const pending = company.attach(async (signal) => {
    started.resolve();
    return new Promise<HermesHub>((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
  }, id);
  await started.promise;
  company.drain();
  await assert.rejects(pending, reason("unreachable"));
  await assert.rejects(company.resolve(a), reason("unreachable"));
  await assert.rejects(
    company.attach(async () => home("b"), id),
    reason("unreachable"),
  );
});

test(
  "a slow primary cannot delay two healthy homes or swap namesakes",
  // Only a hang ends here: the test waits for events, which a loaded machine delivers late.
  { timeout: 60_000 },
  async (t) => {
    const { company, first, list, a, b } = await setup(t);
    const third = home("c");
    await company.attach(async () => third);
    const c = botIdOf(third, "ada");
    const release = Promise.withResolvers<void>();
    const original = first.discover;
    first.discover = async () => {
      await release.promise;
      return original();
    };
    try {
      const roster = await list();
      const namesakes = roster.filter((bot) => bot.profileName === "ada");
      assert.deepEqual(
        namesakes.map((bot) => bot.id),
        [a, b, c],
      );
      assert.equal(namesakes[0]?.machine?.state, "checking");
      assert.equal(new Set(namesakes.map((bot) => bot.machine?.id)).size, 3);
      assert.ok(namesakes.some((item) => item.machine?.state === "online"));
      assert.equal(roster.filter((item) => item.isDefault).length, 1);
    } finally {
      release.resolve();
    }
  },
);

test("slow discovery on one home does not hold a healthy sibling or publish a stale connection", async (t) => {
  const { company, first, second, id, a, b } = await setup(t);
  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const read = second.discover;
  second.discover = async () => {
    started.resolve();
    await release.promise;
    return read();
  };
  const slow = company.resolve(b);
  await started.promise;
  assert.equal(await company.resolve(a), first);
  await company.disconnect(id);
  release.resolve();
  await assert.rejects(slow, reason("unreachable"));
});
