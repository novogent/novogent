import { moveReviews, rewordReviews } from "./review-prompts";
import assert from "node:assert/strict";
import { afterEach, beforeEach, test, type TestContext } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub, type routines } from "@novogent/hermes";
import { z } from "zod";

import { toRoutine } from "../routers/routines";
import { enrollmentFixture } from "./enrollment.fixtures";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { weekStart } from "../schemas/time-zone";
import { GoalDesk, type GoalHermes } from "./goals";
import { serverZone } from "./clock";
import { changePolicy, DEFAULT_POLICY } from "./policy";
import { publishArgs, REVIEWS, ReportDesk, reviewOf, syncReviews } from "./reports";

let store: TestDatabase;
beforeEach(async () => {
  store = createTestDatabase();
  await store.db.insert(user).values({ id: "u1", name: "Deniz", email: "deniz@example.test" });
});
afterEach(() => store.close());

// Thursday 3 December 2026, noon on this machine's clock.
const THURSDAY = new Date(2026, 11, 3, 12).getTime();
const DAY = 24 * 60 * 60 * 1000;

type Job = routines.CronJob;

/** The same profile-scoped HTTP contract as the execution host. No gateway is started. */
function cron(hub: HermesHub, jobs: Job[]) {
  const done: string[] = [];
  let next = 1;
  hub.api.request = async (method, path, input) => {
    if (path === "/api/status")
      return input.schema.parse({ version: "1.0.7", gateway_running: true });
    const profile = input.profile ?? input.query?.profile;
    assert.ok(typeof profile === "string" && profile !== "all");
    if (path.startsWith("/api/webhooks/")) return input.schema.parse({ ok: true });
    if (path === "/api/cron/jobs") {
      if (method === "GET")
        return input.schema.parse(jobs.filter((job) => job.profile === profile));
      assert.equal(method, "POST");
      const fields = z
        .strictObject({
          name: z.string(),
          prompt: z.string(),
          schedule: z.string(),
          timezone: z.string(),
          deliver: z.string(),
          catch_up: z.boolean(),
          context_from: z.array(z.string()),
        })
        .parse(input.body);
      const job: Job = {
        id: `j${next++}`,
        profile,
        name: fields.name,
        timezone: fields.timezone,
        prompt: fields.prompt,
        schedule: { kind: "cron", expr: fields.schedule },
        deliver: fields.deliver,
      };
      jobs.push(job);
      done.push(`create ${profile} ${fields.name} ${fields.schedule} ${fields.deliver}`);
      return input.schema.parse(job);
    }
    const job = jobs.find(
      (candidate) => candidate.profile === profile && path === `/api/cron/jobs/${candidate.id}`,
    );
    assert.ok(job);
    if (method === "DELETE") {
      jobs.splice(jobs.indexOf(job), 1);
      done.push(`remove ${profile} ${job.id}`);
      return input.schema.parse({ ok: true });
    }
    assert.equal(method, "PUT");
    const { updates } = z
      .strictObject({
        updates: z.strictObject({ prompt: z.string(), timezone: z.string() }).partial(),
      })
      .parse(input.body);
    Object.assign(job, updates);
    done.push(`update ${profile} ${job.id}`);
    return input.schema.parse(job);
  };
  return { jobs, done };
}

async function reviews(t: TestContext, jobs: Job[]) {
  const hub = new HermesHub({
    install: { home: "unused", bin: "unused", agentDir: "unused", version: "1.0.7" },
  });
  t.after(() => hub.close());
  const names = ["default", "ada", "bora"];
  await bindTestProfiles(store.db, hub, names);
  const members = names.map((name) => ({ name, botId: botIdOf(hub, name) }));
  return {
    ...cron(hub, jobs),
    source: { db: store.db, hermes: async () => hub },
    sync: (name: string | null) =>
      syncReviews(hub, members, name ? botIdOf(hub, name) : null, ZONE),
  };
}

const ZONE = "Europe/Istanbul";
const weekly = REVIEWS.find((review) => review.kind === "weekly_review")!;
const nightly = REVIEWS.find((review) => review.kind === "nightly_review")!;
const brief = REVIEWS.find((review) => review.kind === "morning_brief")!;

test("the reviews move to the Bot the company picks: made there, taken off every other Bot", async (t) => {
  const hermes = await reviews(t, [
    { id: "a1", profile: "ada", name: "[bot:ada] Weekly review", prompt: weekly.prompt },
    { id: "a2", profile: "ada", name: "[bot:ada] Nightly review", prompt: nightly.prompt },
    // A person's own routine with the same name is not Novogent's review.
    { id: "a3", profile: "ada", name: "[bot:ada] Weekly review", prompt: "Count the orders." },
  ]);
  await hermes.sync("bora");
  assert.deepEqual(hermes.done, [
    "remove ada a1",
    "remove ada a2",
    "create bora [bot:bora] Weekly review 0 8 * * 1 local",
    "create bora [bot:bora] Nightly review 30 23 * * * local",
    "create bora [bot:bora] Morning brief 0 8 * * * local",
  ]);
  assert.deepEqual(
    hermes.jobs.map((job) => [job.profile, reviewOf(job)]),
    [
      ["ada", null],
      ["bora", "weekly_review"],
      ["bora", "nightly_review"],
      ["bora", "morning_brief"],
    ],
  );

  hermes.done.length = 0;
  await hermes.sync("bora");
  assert.deepEqual(hermes.done, [], "a second sync changes nothing");

  await hermes.sync(null);
  assert.deepEqual(
    hermes.jobs.map((job) => job.id),
    ["a3"],
    "no review Bot takes every review off",
  );
});

test("a review a person rescheduled keeps its schedule; a reworded instruction and a second copy are put right", async (t) => {
  const hermes = await reviews(t, [
    {
      id: "b1",
      profile: "bora",
      name: "[bot:bora] Friday wrap-up",
      schedule: { kind: "cron", expr: "0 17 * * 5" },
      prompt: `${weekly.prompt.split("\n")[0]}\nAn older wording.`,
    },
    { id: "b2", profile: "bora", name: "[bot:bora] Weekly review", prompt: weekly.prompt },
    { id: "b3", profile: "bora", name: "[bot:bora] Nightly review", prompt: nightly.prompt },
    { id: "b4", profile: "bora", name: "[bot:bora] Morning brief", prompt: brief.prompt },
  ]);
  await hermes.sync("bora");
  assert.deepEqual(hermes.done, ["remove bora b2", "update bora b1"]);
  const kept = hermes.jobs.find((job) => job.id === "b1");
  assert.equal(kept?.prompt, weekly.prompt);
  assert.equal(kept?.schedule?.expr, "0 17 * * 5", "the person's schedule stays");
});

test("the reviews follow the company to another time zone, except one a person put on another clock", async (t) => {
  const hermes = await reviews(t, []);
  await hermes.sync("ada");
  assert.deepEqual(new Set(hermes.jobs.map((job) => job.timezone)), new Set([ZONE]));
  const [first] = hermes.jobs;
  assert.ok(first);
  first.timezone = "Asia/Tokyo";
  await changePolicy(
    store.db,
    { kind: "person", id: "u1" },
    { ...DEFAULT_POLICY, reviewBot: botIdOf(await hermes.source.hermes(), "ada") },
    null,
  );
  await moveReviews(hermes.source, ZONE, "America/New_York");
  assert.deepEqual(
    hermes.jobs.map((job) => job.timezone),
    ["Asia/Tokyo", "America/New_York", "America/New_York"],
  );
});

test("a reworded instruction reaches a review routine on any Bot at start, and nothing is made or removed", async (t) => {
  const hermes = await reviews(t, [
    {
      id: "c1",
      profile: "ada",
      name: "[bot:ada] Morning brief",
      prompt: `${brief.prompt.split("\n")[0]}\nAn older wording.`,
    },
    { id: "c2", profile: "ada", name: "[bot:ada] Weekly review", prompt: weekly.prompt },
    { id: "c3", profile: "bora", name: "[bot:bora] Count", prompt: "Count the orders." },
  ]);
  await rewordReviews(hermes.source);
  assert.deepEqual(hermes.done, ["update ada c1"]);
  assert.equal(hermes.jobs.find((job) => job.id === "c1")?.prompt, brief.prompt);
});

test("two default profiles with matching job IDs only keep reviews on the selected owner", async (t) => {
  const { db, installations, connect, second, roster } = await enrollmentFixture(t);
  const first = await installations.resolve();
  await installations.attachRemote(connect());
  const [local, remote] = await roster();
  assert.ok(local && remote);
  const same = { profile: "default", id: "shared" };
  const here = cron(first, [{ ...same, prompt: "Own routine" }]);
  const there = cron(second, [
    { ...same, prompt: weekly.prompt.split("\n")[0] + "\nOld instructions." },
  ]);
  await rewordReviews({ db, installations, hermes: installations.resolve });
  assert.deepEqual(here.done, []);
  assert.deepEqual(there.done, ["update default shared"]);
  const members = [{ name: "default", botId: remote.id }];
  await syncReviews(first, [{ name: "default", botId: local.id }], null, ZONE);
  await syncReviews(second, members, remote.id, ZONE);
  await syncReviews(second, members, remote.id, ZONE);
  assert.deepEqual(here.done, []);
  assert.deepEqual(there.jobs.map(reviewOf), ["weekly_review", "nightly_review", "morning_brief"]);
  assert.equal(there.done.length, 3);
});

test("a published report is listed newest first and read back with its body", async () => {
  let at = THURSDAY;
  const desk = new ReportDesk(store.db, { now: () => at });
  let ticks = 0;
  desk.subscribe(() => (ticks += 1));
  const first = await desk.publish(
    "ada",
    publishArgs.parse({
      title: "Night of 2 Dec",
      body: "- Learned **one** thing",
      kind: "nightly_review",
    }),
  );
  at += DAY;
  const second = await desk.publish(
    "bora",
    publishArgs.parse({ title: "Orders today", body: "12 orders.", card_id: "t_abc123" }),
  );
  assert.equal(first.published, true);
  assert.match(String(first.message), /Company, Reports/);
  assert.equal(ticks, 2, "each report reaches open screens");
  const list = await desk.list(10);
  assert.deepEqual(
    list.map((each) => [each.id, each.kind, each.botId, each.title, each.at]),
    [
      [second.id, "report", "bora", "Orders today", THURSDAY + DAY],
      [first.id, "nightly_review", "ada", "Night of 2 Dec", THURSDAY],
    ],
  );
  assert.equal((await desk.read(String(first.id)))?.body, "- Learned **one** thing");
  assert.equal((await desk.read(String(first.id)))?.cardId, null);
  assert.equal((await desk.read(String(second.id)))?.cardId, "t_abc123");
  assert.equal(await desk.read("missing"), null);
  assert.equal((await desk.list(1)).length, 1);
});

test("a listed report carries the start of its body for its row's line, never all of it", async () => {
  const desk = new ReportDesk(store.db, { now: () => THURSDAY });
  const body = `Revenue reached 86 % of the target. ${"More. ".repeat(400)}`;
  await desk.publish("ada", publishArgs.parse({ title: "Week", body }));
  const [listed] = await desk.list(1);
  assert.equal(listed?.opening, body.trim().slice(0, 1000));
});

test("publish_report refuses an empty title or body, a kind it does not know and a card that is no card id", () => {
  assert.equal(publishArgs.safeParse({ title: " ", body: "x" }).success, false);
  assert.equal(publishArgs.safeParse({ title: "x", body: "" }).success, false);
  assert.equal(publishArgs.safeParse({ title: "x", body: "y", kind: "daily" }).success, false);
  assert.equal(publishArgs.safeParse({ title: "x", body: "y".repeat(20_001) }).success, false);
  assert.equal(publishArgs.safeParse({ title: "x", body: "y", card_id: "../t1" }).success, false);
});

const reporter = `b~${"a".repeat(32)}`;
const noHermes: GoalHermes = {
  bots: async () => [reporter],
  cards: async () => [],
  createCard: async () => {
    throw new Error("not used");
  },
  publish: async () => undefined,
  botName: async () => null,
};

test("a week's scorecard has each goal's value that week and the week before, and the weeks offered are those measured", async () => {
  let at = THURSDAY;
  const desk = new GoalDesk(store.db, async () => noHermes, { now: () => at });
  assert.deepEqual(await desk.scorecardWeeks(), [], "no goals, no scorecard");
  const revenue = await desk.saveGoal(
    { kind: "person", id: "u1" },
    { title: "Revenue", target: 10_000, unit: "USD", sourceFile: "finance/revenue.md" },
  );
  const customers = await desk.saveGoal(
    { kind: "person", id: "u1" },
    { title: "Customers", target: 50, unit: "customers", sourceFile: null },
  );
  const report = (goal: string, value: number) =>
    desk.report(reporter, { goal, value, source_file: "finance/revenue.md" });

  at = THURSDAY - 14 * DAY;
  await report(revenue, 2_000);
  at = THURSDAY - 7 * DAY;
  await report(revenue, 3_000);
  await report(customers, 20);
  at = THURSDAY - 7 * DAY + 60_000;
  await report(revenue, 3_500);
  at = THURSDAY;

  const thisWeek = weekStart(THURSDAY, serverZone());
  const lastWeek = weekStart(THURSDAY - 7 * DAY, serverZone());
  assert.deepEqual(await desk.scorecardWeeks(), [
    { weekStart: thisWeek, measured: 0, goals: 2 },
    { weekStart: lastWeek, measured: 2, goals: 2 },
    { weekStart: weekStart(THURSDAY - 14 * DAY, serverZone()), measured: 1, goals: 2 },
  ]);

  const card = await desk.scorecard(lastWeek);
  assert.equal(card.weekStart, lastWeek);
  assert.deepEqual(
    card.lines.map((line) => [line.title, line.thisWeek?.value, line.lastWeek?.value, line.target]),
    [
      ["Revenue", 3_500, 2_000, 10_000],
      ["Customers", 20, undefined, 50],
    ],
  );
  const now = await desk.scorecard(thisWeek);
  assert.deepEqual(
    now.lines.map((line) => [line.thisWeek, line.lastWeek?.value]),
    [
      [null, 3_500],
      [null, 20],
    ],
  );
});

test("a review routine reads as Novogent's review while it keeps Novogent's name, and as itself once renamed", () => {
  const routine = (name: string, prompt: string) =>
    toRoutine("b~11111111111111111111111111111111", {
      id: "r1",
      profile: "bora",
      name: `[bot:bora] ${name}`,
      prompt,
    });
  assert.equal(routine("Weekly review", weekly.prompt).review, "weekly_review");
  assert.equal(routine("Nightly review", nightly.prompt).review, "nightly_review");
  assert.equal(routine("Friday wrap-up", weekly.prompt).review, null, "a person's name stays");
  assert.equal(routine("Weekly review", "Count the orders.").review, null, "not Novogent's review");
});
