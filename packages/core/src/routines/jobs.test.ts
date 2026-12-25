import assert from "node:assert/strict";
import { test } from "node:test";

import { createRoutineInputSchema } from "@novogent/api/schemas/routines";

import { JOB_ASKS, jobRoutine, jobState, type SetUpJob } from "./jobs.ts";

const BOT = `b~${"1".repeat(32)}`;
const OTHER = `b~${"2".repeat(32)}`;

test("a job names the Bots that can do it, and otherwise the account it lacks", () => {
  const bots = [
    { botId: BOT, mail: "missing" as const, calendar: "ready" as const },
    { botId: OTHER, mail: "signIn" as const, calendar: "missing" as const },
  ];
  const ready = { state: "ready", bots: [BOT] };
  assert.deepEqual(jobState("meeting-page", { bots, connects: true }), ready);
  assert.deepEqual(jobState("look", { bots, connects: true }), ready);
  assert.deepEqual(jobState("mail-sort", { bots, connects: true }), {
    state: "connect",
    botId: OTHER,
    account: "mail",
    signIn: true,
  });
  assert.equal(jobState("mail-sort", { bots, connects: false }).state, "askOwner");
  const unread = [{ botId: BOT, mail: "unknown" as const, calendar: "unknown" as const }];
  assert.deepEqual(jobState("mail-sort", { bots: unread, connects: true }), { state: "unread" });
});

test("every job makes a routine the server takes, marked as that job", () => {
  for (const job of Object.keys(JOB_ASKS) as SetUpJob[])
    for (const answer of JOB_ASKS[job].options) {
      const made = jobRoutine(job, answer, { botId: BOT, name: "Mail", timezone: "Europe/Berlin" });
      assert.equal(createRoutineInputSchema.parse(made).job, job);
      // One that looks all day wakes its Bot only for something new.
      assert.equal(made.when.kind === "every", made.startsWhen !== undefined);
    }
});
