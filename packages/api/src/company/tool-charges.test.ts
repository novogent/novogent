import assert from "node:assert/strict";
import { test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase } from "@novogent/db/testing";

import { currentSpend } from "./meter";
import { chargeCalls } from "./tool-charges";
import { replacedToolPrices, setToolPrices, toolPricesOf } from "./tool-prices";
import { listAudit } from "./audit";

const BOT = "b~11111111111111111111111111111111";
const NOW = new Date(2026, 5, 10, 9).getTime();
const OWNER = { kind: "person" as const, id: "u1" };
const REF = { botId: BOT, connection: "pictures" };
const call = (outcome: "ok" | "error", tool = "mcp__pictures__make_image") => ({
  tool,
  outcome,
  session: "s1",
  at: NOW,
});

async function setup() {
  const { db, close } = createTestDatabase();
  await db.insert(user).values({ id: "u1", name: "Owner", email: "owner@example.test" });
  // Without a stop inside a chat nothing is written to Hermes.
  const source = { db, hermes: () => assert.fail("Unexpected Hermes call") };
  return { db, close, source };
}

test("ten calls at $0.10 add $1 to the Bot's month, and a failed or unpriced one adds nothing", async (t) => {
  const { db, close, source } = await setup();
  t.after(close);
  const values = {
    unit: "usd" as const,
    creditUsd: null,
    prices: { "make-image": 0.1 },
    chatLimit: null,
  };
  await setToolPrices(source, OWNER, REF, values);
  const calls = Array.from({ length: 10 }, () => call("ok"));
  await chargeCalls(db, BOT, [...calls, call("error"), call("ok", "mcp__pictures__list")], NOW);
  const { spends, total } = await currentSpend(db, "2026-06");
  assert.equal(spends.get(BOT)?.tools?.toFixed(6), "1.000000");
  assert.equal(total.toFixed(6), "1.000000");
  assert.equal((await currentSpend(db, "2026-07")).total, 0);

  const [entry] = (await listAudit(db, { limit: 5 })).entries;
  assert.ok(entry?.subject === "toolPrice" && entry.undoable && entry.tools === 1);
  assert.equal((await replacedToolPrices(db, entry.id))?.values, null);
  await setToolPrices(source, OWNER, REF, null, entry.id);
  const after = await toolPricesOf(db, REF, NOW);
  assert.equal(after.values, null);
  assert.equal(after.spent.toFixed(6), "1.000000", "what was spent stays spent");
});

test("a tool whose name Hermes shortens is charged too", async (t) => {
  const { db, close, source } = await setup();
  t.after(close);
  const tool = "make_a_very_long_name_for_a_tool_that_draws_one_picture_at_a_time";
  const values = { unit: "usd" as const, creditUsd: null, prices: { [tool]: 2 }, chatLimit: null };
  await setToolPrices(source, OWNER, REF, values);
  // What `mcp_prefixed_tool_name` of the installed Hermes answers for it.
  const named = "mcp__pictures__make_a_very_long_name_for_a_tool_that_dr_7f47470a";
  await chargeCalls(db, BOT, [call("ok", named)], NOW);
  assert.equal((await toolPricesOf(db, REF, NOW)).spent, 2);
});

test("credits cost what one credit is said to cost", async (t) => {
  const { db, close, source } = await setup();
  t.after(close);
  const values = {
    unit: "credit" as const,
    creditUsd: 0.02,
    prices: { "make-image": 5 },
    chatLimit: null,
  };
  await setToolPrices(source, OWNER, REF, values);
  await chargeCalls(db, BOT, [call("ok")], NOW);
  assert.equal((await toolPricesOf(db, REF, NOW)).spent.toFixed(6), "0.100000");
});
