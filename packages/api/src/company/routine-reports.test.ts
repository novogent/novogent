import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { boardRoute } from "@novogent/db/schema/goals";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub, type kanban, type routines } from "@novogent/hermes";
import { HERMES_MIN_VERSION } from "@novogent/hermes/install";
import { z } from "zod";

import { recordAuthority, standingBehind } from "../access/authority";
import { readResults, reportOf, saveReportsTo } from "../routines/results";
import { bindTestProfiles } from "./identity.fixtures";
import { companyBots, CompanyHermes } from "./installations";
import {
  CorrectedEnough,
  followRoutineReports,
  NoOpenReport,
  settleReport,
} from "./routine-reports";

const START = Date.UTC(2026, 0, 5, 9);
const MINUTE = 60_000;

/** A Hermes whose Bot `buyer` holds one routine, and a clock that the looks go by. */
async function setup(t: TestContext) {
  const { db, close } = createTestDatabase();
  const home = mkdtempSync(join(tmpdir(), "novogent-reports-"));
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
  let now = START;
  let output = "";
  const job = {
    id: "r1",
    profile: "buyer",
    name: "Stock check",
    prompt: "Check the stock.",
    schedule: { kind: "cron", expr: "0 9 * * *" },
    enabled: true,
  } as routines.CronJob;
  const cards: kanban.CardDetail[] = [];
  hub.api.request = async (method, path, input) => {
    const answer = () => {
      if (path === "/api/cron/jobs") return input.query?.["profile"] === "buyer" ? [job] : [];
      if (path === "/api/cron/jobs/r1") return job;
      if (path === "/api/cron/jobs/r1/runs")
        return {
          runs: [
            { id: `run-${now}`, source: "cron", started_at: now / 1000, ended_at: now / 1000 },
          ],
        };
      if (path.endsWith("/messages"))
        return { messages: output ? [{ role: "assistant", content: output }] : [] };
      if (path === "/api/status") return { version: HERMES_MIN_VERSION, gateway_running: true };
      if (path === "/api/config") return {};
      if (method === "POST" && path.endsWith("/tasks")) {
        const fields = z.looseObject({ title: z.string(), body: z.string() }).parse(input.body);
        const id = `t_${cards.length + 1}`;
        const task = { assignee: null, ...fields, id, status: "ready", created_at: 1 };
        const links = { parents: [], children: [] };
        cards.push({ task, comments: [], events: [], links, link_tasks: [], attachments: [] });
        return cards.at(-1);
      }
      return cards.find(({ task }) => path.endsWith(`/tasks/${task.id}`)) ?? {};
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
  const buyer = idOf("buyer");
  await recordAuthority(db, { kind: "routine", botId: buyer, routineId: "r1" }, "owner");
  const logged: string[] = [];
  const look = followRoutineReports(source, (line) => logged.push(line));
  const later = async (minutes = 61) => {
    now += minutes * MINUTE;
    await look(now);
    assert.deepEqual(logged, []);
  };
  /** The routine runs an hour later and is looked at. */
  const runs = async (status: "ok" | "error", words = "") => {
    now += 61 * MINUTE;
    output = words;
    const at = new Date(now).toISOString();
    Object.assign(job, {
      last_run_at: at,
      last_status: status,
      last_failure: status === "error" ? { at, detail: "No access" } : null,
    });
    await look(now);
    assert.deepEqual(logged, []);
  };
  const report = async () => reportOf(await readResults(db), buyer, "r1").report;
  const settle = (verdict: "accept" | "correct" | "escalate") =>
    settleReport(db, { botId: buyer, routineId: "r1", verdict, note: "Signed in again" });
  await later();
  return { db, job, cards, buyer, idOf, later, runs, report, settle, now: () => now };
}

test("a failure goes to the Bot above once, and after two corrections to a person", async (t) => {
  const { db, cards, runs, report, settle, idOf } = await setup(t);
  await runs("ok", "All in stock");
  assert.equal(cards.length, 0, "a good result nobody asked to see");
  await runs("error");
  await runs("error");
  assert.equal(cards.length, 1, "one card while it is being looked into");
  assert.equal((await report())?.by, idOf("default"));
  assert.match(cards[0]?.task.body ?? "", /No access/);
  const [route] = await db.select().from(boardRoute);
  assert.equal(
    await standingBehind(db, { kind: "card", cardId: route?.id ?? "" }),
    "owner",
    "the card works for the person the routine runs for",
  );
  await settle("correct");
  assert.equal((await report())?.status, "following");
  await runs("error");
  await settle("correct");
  await runs("error");
  assert.equal(cards.length, 3);
  assert.match(cards[2]?.task.body ?? "", /Do not correct it again[\s\S]*escalate/);
  await assert.rejects(settle("correct"), CorrectedEnough);
  await settle("escalate");
  await runs("error");
  assert.equal(cards.length, 3, "a person has it");
  await runs("ok", "All in stock");
  assert.equal(await report(), null);
  await assert.rejects(settle("accept"), NoOpenReport);
});

test("an empty and a missing run count, and every result goes to the Bot chosen for it", async (t) => {
  const { db, job, cards, buyer, idOf, later, runs, report, settle, now } = await setup(t);
  await runs("ok");
  assert.match(cards[0]?.task.body ?? "", /without a result/);
  await settle("correct");
  await runs("ok", "All in stock");
  assert.equal(await report(), null);

  job.next_run_at = new Date(now() + MINUTE).toISOString();
  await later();
  assert.equal(cards.length, 1, "Hermes may still catch up");
  for (let looks = 0; looks < 10; looks += 1) await later(1);
  assert.match(cards[1]?.task.body ?? "", /never started/);
  await settle("correct");
  job.next_run_at = null;

  await saveReportsTo(db, buyer, "r1", idOf("ops"));
  await runs("ok", "Two are missing");
  assert.equal((await report())?.by, idOf("ops"));
  assert.match(cards[2]?.task.body ?? "", /Two are missing/);
  await settle("accept");
  assert.equal(await report(), null);
});
