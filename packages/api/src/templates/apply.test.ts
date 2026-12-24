import { bindingKey } from "./placement";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { goal } from "@novogent/db/schema/goals";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";

import { goalDesk } from "../company/goals";
import { botIdOf, discoverBots } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { organizationDesk } from "../company/organization";
import { changePolicy, readPolicy } from "../company/policy";
import { viewDesk } from "../company/views";
import { testAccess } from "../access/access.fixtures";
import { applyPlan, leadsFirst, madeKey, planBindings, type ApplyContext } from "./apply";
import { templateCatalog } from "./catalog";
import { startingPlan } from "./plan";
import { planView } from "./view";

// The parts Novogent keeps itself, on a real database and folder. A test roster answers discovery.
// Other Hermes calls fail. `pnpm dev:company` brings a whole plan into a Hermes.

const catalog = templateCatalog();
const template = catalog.company("agency", "en")?.plan;
assert.ok(template);
const plan = startingPlan(template);

let store: TestDatabase;
let workspace: string;
let context: ApplyContext;
let hub: HermesHub;
beforeEach(async () => {
  store = createTestDatabase();
  await store.db.insert(user).values({ id: "u1", name: "Deniz", email: "deniz@example.test" });
  workspace = await mkdtemp(join(tmpdir(), "novogent-apply-test-"));
  hub = new HermesHub({
    install: { home: workspace, agentDir: workspace, bin: "unused" },
    cwd: workspace,
  });
  hub.api.request = async () => {
    throw new Error("Hermes is down");
  };
  await bindTestProfiles(store.db, hub, ["default", ...plan.bots.map(({ id }) => id)]);
  context = {
    db: store.db,
    session: null,
    trustedOrigins: [],
    hermes: () => Promise.resolve(hub),
    actor: { kind: "person", id: "u1" },
    access: testAccess([], true),
  };
});
afterEach(async () => {
  try {
    // Both queues read the database and write into this test's Hermes home.
    await organizationDesk(context).settled();
    await goalDesk({ db: store.db, hermes: context.hermes }).publish();
  } finally {
    await hub.close();
    store.close();
    await rm(workspace, { recursive: true, force: true });
  }
});

test("what Hermes refuses is told and the rest comes in; applying again brings only what is missing", async () => {
  // A file the company has already is its own.
  await mkdir(join(workspace, "company"), { recursive: true });
  const own = plan.files[0];
  if (own) {
    await mkdir(join(workspace, own.path, ".."), { recursive: true });
    await writeFile(join(workspace, own.path), "ours");
  }
  const steps: string[] = [];
  const first = await applyPlan(
    { context, catalog },
    { plan },
    { steps: (list) => steps.push(...list.map(({ stage }) => stage)) },
  );
  assert.ok(steps.includes("files") && steps.includes("goals") && steps.includes("routines"));
  assert.ok(!steps.includes("tasks"), "Bots the company had get no first task");
  assert.ok(first.problems.some(({ part }) => part.startsWith("routines.")));
  assert.ok(first.problems.every(({ message }) => message.length > 0));
  const { here } = planBindings(await discoverBots(hub), first.done);
  assert.ok(planView(plan).bots.every((bot) => bot.botId === null));
  for (const { id, botId } of planView(plan, here).bots) {
    assert.equal(botId, botIdOf(hub, id));
    assert.ok(first.done.includes(bindingKey(id, botId)));
  }

  const goals = await store.db.select().from(goal);
  assert.deepEqual(
    goals.map((row) => row.title).sort(),
    plan.goals.map((each) => each.title).sort(),
  );
  assert.deepEqual(
    (await viewDesk(store.db).list()).map((view) => view.name).sort(),
    plan.views.map((view) => view.id).sort(),
  );
  const records = await readFile(join(workspace, "company/records.json"), "utf8");
  assert.deepEqual(
    Object.keys((JSON.parse(records) as { datasets: object }).datasets).sort(),
    Object.keys(plan.records?.datasets ?? {}).sort(),
  );
  if (own) assert.equal(await readFile(join(workspace, own.path), "utf8"), "ours");

  // What a person took away since stays away: its key is in the ledger.
  await store.db.delete(goal);
  const second = await applyPlan({ context, catalog }, { plan, done: first.done });
  assert.deepEqual(await store.db.select().from(goal), []);
  assert.deepEqual(
    second.problems.map(({ part }) => part),
    first.problems.map(({ part }) => part),
    "only what failed is tried again",
  );
});

test("a Bot's plan leaves what people decide to a person and brings the rest of the policy in", async () => {
  const stands = await readPolicy(store.db);
  const before = { ...stands.policy, holdSends: true };
  await changePolicy(
    store.db,
    { kind: "person", id: "u1" },
    before,
    stands.updatedAt?.getTime() ?? null,
  );
  const topic = "Anything about the lease";
  const freer = {
    ...plan,
    policy: {
      ...plan.policy,
      act: "Everything.",
      record: "Nothing.",
      holdSends: false,
      spendLimitCents: 12_300,
      closedList: [topic],
      reviewBot: undefined,
    },
  };
  const policyProblem = async (actor: ApplyContext["actor"]) =>
    (await applyPlan({ context: { ...context, actor }, catalog }, { plan: freer })).problems.find(
      ({ part }) => part === "policy",
    )?.message;
  const now = async () => {
    const { policy } = await readPolicy(store.db);
    const { holdSends, spendLimitCents, levels, closedList } = policy;
    return [holdSends, spendLimitCents, levels, closedList.at(-1)?.text];
  };
  assert.match((await policyProblem({ kind: "bot", id: "ada" })) ?? "", /Only a person/);
  assert.deepEqual(await now(), [true, before.spendLimitCents, before.levels, topic]);
  assert.equal(await policyProblem({ kind: "person", id: "u1" }), undefined);
  const levels = { act: "Everything.", record: "Nothing." };
  assert.deepEqual(await now(), [false, 12_300, levels, topic]);
});

test("a Bot this plan made keeps its first task until it is filed, and leads are made first", async () => {
  const [bot] = plan.bots.filter(({ firstTask }) => firstTask);
  assert.ok(bot);
  const botId = botIdOf(hub, bot.id);
  const { problems } = await applyPlan(
    { context, catalog },
    { plan, done: [bindingKey(bot.id, botId), madeKey(botId)] },
  );
  assert.ok(problems.some(({ part }) => part === `bots.${bot.id}.firstTask`));

  const led = leadsFirst([
    { ...bot, id: "junior", reportsTo: "lead" },
    { ...bot, id: "lead", reportsTo: "main" },
  ]);
  assert.deepEqual(
    led.map(({ id }) => id),
    ["lead", "junior"],
  );
});

test("a Bot whose making a stop cut short is finished instead of taken for one the company had", async () => {
  const [bot] = plan.bots;
  assert.ok(bot);
  const steps: string[] = [];
  const making = (id: string, step: string) => {
    if (id !== bot.id) return;
    steps.push(step);
    if (step === "look") throw new Error("stopped again");
  };
  await applyPlan({ context, catalog }, { plan }, { making });
  assert.deepEqual(steps, [], "a Bot the company had keeps what it is");
  const botId = botIdOf(hub, bot.id);
  const { done, problems } = await applyPlan(
    { context, catalog },
    { plan, done: [bindingKey(bot.id, botId), `begun@${botId}`] },
    { making },
  );
  assert.deepEqual(steps, ["profile", "look"], "its profile, which is there, is not made again");
  assert.ok(problems.some(({ part }) => part === `bots.${bot.id}`));
  assert.ok(!done.includes(madeKey(botId)), "the next run finishes it");

  const replacement = await hub.discover();
  const prior = replacement.profiles.find(({ profile }) => profile.name === bot.id);
  assert.ok(prior);
  prior.proof = "replacement";
  hub.discover = async () => replacement;
  const retry = await applyPlan({ context, catalog }, { plan, done }, { making });
  assert.notEqual(botIdOf(hub, bot.id), botId);
  assert.deepEqual(steps, ["profile", "look"], "a namesake must never resume another Bot's setup");
  assert.ok(retry.problems.some(({ part }) => part === `bots.${bot.id}`));
  assert.ok(!planBindings(await discoverBots(hub), done).here.has(bot.id));
});
