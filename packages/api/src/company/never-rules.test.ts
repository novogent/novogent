import assert from "node:assert/strict";
import { test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase } from "@novogent/db/testing";

import { cleanAddress, neverRuleValuesSchema } from "../schemas/never-rules";
import { listAudit } from "./audit";
import { neverFile, readNeverRules } from "./never-file";
import { addNeverRule, removeNeverRule, undoNeverRule } from "./never-rules";

const OWNER = { kind: "person" as const, id: "u1" };
const BOT = { kind: "bot" as const, id: `b~${"1".repeat(32)}` };
const rule = neverRuleValuesSchema.parse({
  bots: null,
  what: "send",
  connection: "gmail",
  tool: null,
  to: "these",
  addresses: ["Anna <Anna@Buyer.example>", "partner.example", "+90 555 123 45 67"],
});

async function company(t: { after: (close: () => void) => void }) {
  const { db, close } = createTestDatabase();
  t.after(close);
  await db.insert(user).values({ id: "u1", name: "Owner", email: "owner@example.test" });
  const source = { db, hermes: () => Promise.reject(new Error("Hermes is not running.")) };
  return { db, source };
}

test("a rule is kept with clean addresses, reaches the plugin's file and comes back by its undo", async (t) => {
  const { db, source } = await company(t);
  // Hermes cannot be reached, so the rule is kept and does not hold there yet.
  assert.equal(await addNeverRule(source, OWNER, rule), false);
  const [kept] = await readNeverRules(db);
  assert.ok(kept);
  assert.deepEqual(kept.addresses, ["anna@buyer.example", "@partner.example", "+905551234567"]);
  assert.equal(kept.createdBy, "Owner");
  const file = JSON.parse(neverFile([kept]));
  assert.deepEqual(file.rules[0].prefixes, ["mcp__gmail__", "connectors__gmail__"]);
  assert.match(file.rules[0].say, /never send a message with gmail to anna@buyer\.example/);

  assert.equal(await removeNeverRule(source, OWNER, kept.id), false);
  assert.deepEqual(await readNeverRules(db), []);
  const [removal] = (await listAudit(db, { limit: 5 })).entries;
  assert.ok(removal?.subject === "neverRule" && removal.undoable && !removal.added);
  assert.equal(await undoNeverRule(source, OWNER, removal.id), true);
  assert.deepEqual(await readNeverRules(db), [kept]);
});

test("a Bot adds a rule and never takes one away, by the undo of its own change either", async (t) => {
  const { db, source } = await company(t);
  await addNeverRule(source, BOT, rule);
  const [kept] = await readNeverRules(db);
  const [added] = (await listAudit(db, { limit: 5 })).entries;
  assert.ok(kept && added);
  await assert.rejects(removeNeverRule(source, BOT, kept.id), { code: "FORBIDDEN" });
  await assert.rejects(undoNeverRule(source, BOT, added.id), { code: "FORBIDDEN" });
  assert.equal((await readNeverRules(db)).length, 1);
});

test("an address the check could not read is refused", () => {
  assert.equal(cleanAddress("anna"), null);
  assert.equal(cleanAddress("555 12"), null);
  assert.equal(neverRuleValuesSchema.safeParse({ ...rule, addresses: ["anna"] }).success, false);
  assert.equal(neverRuleValuesSchema.safeParse({ ...rule, what: "remove" }).success, false);
});
