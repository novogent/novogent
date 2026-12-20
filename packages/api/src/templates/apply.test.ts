import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { goal } from "@novogent/db/schema/goals";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import type { HermesHub } from "@novogent/hermes";

import { viewDesk } from "../company/views";
import { applyPlan, leadsFirst, madeKey, type ApplyContext } from "./apply";
import { templateCatalog } from "./catalog";
import { startingPlan } from "./plan";

// The parts Novogent keeps itself, on a real database and folder; every call that reaches Hermes
// fails here. `pnpm dev:company` brings a whole plan into a Hermes.

const catalog = templateCatalog();
const template = catalog.company("agency", "en")?.plan;
assert.ok(template);
const plan = startingPlan(template);

let store: TestDatabase;
let workspace: string;
let context: ApplyContext;
beforeEach(async () => {
  store = createTestDatabase();
  await store.db.insert(user).values({ id: "u1", name: "Deniz", email: "deniz@example.test" });
  workspace = await mkdtemp(join(tmpdir(), "novogent-apply-test-"));
  const down = () => Promise.reject(new Error("Hermes is down"));
  const hub = {
    workspace,
    api: { request: down },
    listBots: () =>
      Promise.resolve(
        [{ name: "default", is_default: true }, ...plan.bots.map(({ id }) => ({ name: id }))].map(
          (row) => ({ is_default: false, ...row }),
        ),
      ),
  } as unknown as HermesHub;
  context = {
    db: store.db,
    session: null,
    trustedOrigins: [],
    hermes: () => Promise.resolve(hub),
    actor: { kind: "person", id: "u1" },
  };
});
const folders: string[] = [];
afterEach(() => {
  folders.push(workspace);
  store.close();
});
after(() => Promise.all(folders.map((folder) => rm(folder, { recursive: true, force: true }))));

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

test("a Bot this plan made keeps its first task until it is filed, and leads are made first", async () => {
  const [bot] = plan.bots.filter(({ firstTask }) => firstTask);
  assert.ok(bot);
  const { problems } = await applyPlan({ context, catalog }, { plan, done: [madeKey(bot.id)] });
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
  const { done, problems } = await applyPlan(
    { context, catalog },
    { plan, done: [`begun@${bot.id}`] },
    { making },
  );
  assert.deepEqual(steps, ["profile", "look"], "its profile, which is there, is not made again");
  assert.ok(problems.some(({ part }) => part === `bots.${bot.id}`));
  assert.ok(!done.includes(madeKey(bot.id)), "the next run finishes it");
});
