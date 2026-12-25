import assert from "node:assert/strict";
import { test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase } from "@novogent/db/testing";

import { listAudit, NotUndoable } from "./audit";
import { readPlanPrices, setPlanPrice, undoPlanPrice } from "./plan-prices";

const OWNER = { kind: "person" as const, id: "u1" };

test("a plan's price is kept with its undo, and only the latest change can be undone", async (t) => {
  const { db, close } = createTestDatabase();
  t.after(close);
  await db.insert(user).values({ id: "u1", name: "Owner", email: "owner@example.test" });
  const price = { name: "ChatGPT", amount: 2_000, currency: "USD" };
  await setPlanPrice(db, OWNER, "openai-codex", price);
  await setPlanPrice(db, OWNER, "openai-codex", { ...price, amount: 20_000 });
  const [second, first] = (await listAudit(db, { limit: 5 })).entries;
  assert.ok(first && second?.subject === "planPrice" && second.undoable);
  await assert.rejects(undoPlanPrice(db, OWNER, first.id), NotUndoable);
  assert.equal(await undoPlanPrice(db, OWNER, second.id), true);
  assert.deepEqual(await readPlanPrices(db), [{ service: "openai-codex", ...price }]);
});
