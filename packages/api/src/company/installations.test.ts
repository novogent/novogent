import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub, type DiscoveredHome } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { appRouter } from "../routers/index";
import { BindingError } from "./bindings";
import { botIdOf, installationOf } from "./identity";
import { CompanyHermes } from "./installations";

function home(key: string, version = "1.0.7") {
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
    session: null,
    bot: { profile: a, person: null },
    trustedOrigins: [],
    hermes: company.resolve,
  };
  const list = () => call(appRouter.bots.list, undefined, { context });
  return { company, first, second, id, a, b, list };
}

const reason = (expected: BindingError["reason"]) => (error: unknown) =>
  error instanceof BindingError && error.reason === expected;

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

test("reconnect checks the installation and a missing home cannot empty the roster or borrow its peer", async (t) => {
  const { company, first, second, id, a, b, list } = await setup(t);
  const original = first.bot("ada");
  const retired = second.bot("ada");
  await company.disconnect(id);
  assert.ok(!second.isCurrent(retired));
  assert.ok(first.isCurrent(original));
  await assert.rejects(company.resolve(b), reason("unreachable"));
  await assert.rejects(
    list(),
    (e: unknown) => e instanceof ORPCError && e.code === "SERVICE_UNAVAILABLE",
  );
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
  await company.close();
  assert.ok(!first.isCurrent(original));
  await assert.rejects(company.resolve(), reason("unreachable"));
  await assert.rejects(company.resolve(b), reason("unreachable"));
});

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
