import assert from "node:assert/strict";
import { test } from "node:test";

import { botAction } from "@novogent/db/schema/actions";
import { connectionState } from "@novogent/db/schema/waiting";
import { createTestDatabase } from "@novogent/db/testing";

import type { RoutineRun } from "../schemas/routines";
import { accountCause, failureCause } from "./causes";
import { withSources } from "./runs";

const quiet = (id: string): RoutineRun & { botId: string } => ({
  id,
  botId: "ada",
  startedAt: 1,
  endedAt: 2,
  outcome: "quiet",
  output: null,
  reason: null,
  decisions: [],
});

test("a quiet run that could not read its source says so, and one that got through stays quiet", async (t) => {
  const { db, close } = createTestDatabase();
  t.after(close);
  await db.insert(connectionState).values({ botId: "ada", name: "gmail" });
  let at = 0;
  const call = (session: string, outcome: "ok" | "error") => ({
    id: `${session}-${(at += 1)}`,
    botId: "ada",
    tool: "mcp__gmail__search",
    outcome,
    summary: "",
    durationMs: 1,
    session,
    at: new Date(at),
  });
  await db
    .insert(botAction)
    .values([call("lost", "error"), call("again", "error"), call("again", "ok")]);
  const read = await withSources(
    db,
    ["lost", "again", "asleep", "unread"].map(quiet),
    ({ id }) => ({
      usedTools: id === "asleep" ? false : null,
      instruction: "Tell me about new mail in Gmail",
    }),
  );
  assert.deepEqual(
    read.map(({ outcome, source }) => [outcome, source]),
    [
      ["unchecked", "gmail"],
      ["quiet", undefined],
      ["unchecked", "gmail"],
      ["quiet", undefined],
    ],
  );
});

test("a failure is the account's own, a limit that passes, or a cause that numbers do not change", () => {
  const failure = (code: string) => ({ layer: "provider", code });
  assert.equal(accountCause(failure("billing"), ""), "credit");
  assert.equal(accountCause(failure("rate_limit"), ""), "limit");
  assert.equal(accountCause(null, "Script exited with code 2"), null);
  assert.equal(failureCause(null, "Row 12 is bad"), failureCause(null, "Row 13 is bad"));
  assert.notEqual(failureCause(null, "Row 12 is bad"), failureCause(null, "No access"));
});
