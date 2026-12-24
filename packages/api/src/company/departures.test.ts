import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { botDeparture } from "@novogent/db/schema/departures";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub, type kanban, type routines } from "@novogent/hermes";
import { HERMES_MIN_VERSION } from "@novogent/hermes/install";
import { z } from "zod";

import { recordAuthority, standingBehind } from "../access/authority";
import {
  followDepartures,
  moveWork,
  namesBot,
  openDepartures,
  recordDeparture,
  settleDeparture,
} from "./departures";
import { bindTestProfiles } from "./identity.fixtures";
import { companyBots, CompanyHermes } from "./installations";

const system = { kind: "system", id: null } as const;

async function setup(t: TestContext) {
  const { db, close } = createTestDatabase();
  const home = mkdtempSync(join(tmpdir(), "novogent-departures-"));
  t.after(() => {
    close();
    rmSync(home, { recursive: true, force: true });
  });
  await db
    .insert(user)
    .values({ id: "owner", name: "Owner", email: "owner@example.test", superadmin: true });
  const hub = new HermesHub({
    install: { home, bin: "unused", agentDir: "unused", version: HERMES_MIN_VERSION },
  });
  const jobs: routines.CronJob[] = [];
  const cards: kanban.CardDetail[] = [];
  hub.api.request = async (method, path, input) => {
    const answer = () => {
      if (path === "/api/cron/jobs" && method === "GET")
        return jobs.filter((job) => job.profile === input.query?.["profile"]);
      if (path === "/api/cron/jobs") {
        const fields = z.looseObject({ schedule: z.string() }).parse(input.body);
        const job = {
          ...fields,
          id: `new${jobs.length}`,
          profile: input.profile ?? "default",
          schedule: { kind: "cron", expr: fields.schedule },
        };
        jobs.push(job as routines.CronJob);
        return job;
      }
      if (path.startsWith("/api/cron/jobs/"))
        return jobs.find((job) => path.includes(job.id)) ?? assert.fail(path);
      if (path === "/api/cron/delivery-targets") return { targets: [] };
      if (path === "/api/profiles") return { profiles: [] };
      if (path === "/api/status") return { version: HERMES_MIN_VERSION, gateway_running: true };
      if (path === "/api/config") return {};
      if (path.endsWith("/board"))
        return { columns: [{ name: "all", tasks: cards.map(({ task }) => task) }] };
      if (method === "POST" && path.endsWith("/tasks")) {
        const fields = z.looseObject({ title: z.string(), body: z.string() }).parse(input.body);
        const task = { assignee: null, ...fields, id: "t-1", status: "ready", created_at: 1 };
        const links = { parents: [], children: [] };
        cards.push({ task, comments: [], events: [], links, link_tasks: [], attachments: [] });
        return cards.at(-1);
      }
      const card = cards.find(({ task }) => path.includes(`/tasks/${task.id}`));
      if (card && method === "PATCH")
        Object.assign(card.task, z.object({ assignee: z.string().optional() }).parse(input.body));
      return card ?? {};
    };
    return input.schema.parse(answer());
  };
  const installations = new CompanyHermes(db, async () => hub);
  t.after(() => installations.close());
  await bindTestProfiles(db, hub, ["default", "buyer", "ops"]);
  const source = { db, installations, hermes: async () => hub };
  const bots = await companyBots(source);
  const idOf = (profile: string) =>
    bots.find((bot) => bot.profileName === profile)?.id ?? assert.fail(profile);
  jobs.push({
    id: "old1",
    profile: "buyer",
    name: "Stock check",
    prompt: "Check the stock.",
    schedule: { kind: "cron", expr: "0 9 * * *" },
    enabled: true,
  } as routines.CronJob);
  await recordAuthority(db, { kind: "routine", botId: idOf("buyer"), routineId: "old1" }, "owner");
  const remove = async () => {
    jobs.splice(0, jobs.length, ...jobs.filter((job) => job.profile !== "buyer"));
    await bindTestProfiles(db, hub, ["default", "ops"]);
  };
  return { db, hub, source, jobs, cards, idOf, remove };
}

test("a Bot is named by a whole word only", () => {
  assert.ok(namesBot("Ask satın-alma for the total.", ["satın-alma"]));
  assert.ok(!namesBot("Ask satın-alma-2 for the total.", ["satın-alma"]));
  assert.ok(!namesBot("Operations", ["ops", ""]));
});

test("a named successor gets the routines once, for the same person", async (t) => {
  const { db, source, jobs, idOf, remove } = await setup(t);
  const [buyer, ops] = [idOf("buyer"), idOf("ops")];
  await recordDeparture(source, buyer, "owner", ops);
  await remove();
  const [moved] = await Promise.all([
    settleDeparture(source, system, buyer, ops),
    moveWork(source, system, buyer, ops, "owner"),
  ]);
  assert.equal(moved?.routines, 1);
  const made = jobs.filter((job) => job.profile === "ops");
  assert.deepEqual(
    made.map((job) => job.prompt),
    ["Check the stock."],
  );
  assert.equal(
    await standingBehind(db, { kind: "routine", botId: ops, routineId: made[0]?.id ?? "" }),
    "owner",
  );
  assert.deepEqual(await openDepartures(db), []);
});

test("without a successor the main Bot gets a card, and a Bot made again gets the work", async (t) => {
  const { db, hub, source, jobs, cards, idOf, remove } = await setup(t);
  const buyer = idOf("buyer");
  await recordDeparture(source, buyer, "owner", null);
  await remove();
  const logged: string[] = [];
  const look = followDepartures(source, (line) => logged.push(line));
  await look();
  assert.deepEqual(logged, []);
  assert.equal(cards.length, 1);
  assert.match(cards[0]?.task.body ?? "", /Stock check/);
  assert.equal(cards[0]?.task.assignee, "default");
  assert.equal((await openDepartures(db)).length, 1);

  await bindTestProfiles(db, hub, ["default", "ops", "buyer"]);
  await look();
  assert.deepEqual(logged, []);
  const [row] = await db.select().from(botDeparture);
  assert.ok(row?.successor && row.successor !== buyer);
  assert.equal(jobs.filter((job) => job.profile === "buyer").length, 1);
  assert.equal(cards.length, 1);
});
