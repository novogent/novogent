import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { auditEntry, decision } from "@novogent/db/schema/company";
import { orgMember } from "@novogent/db/schema/organization";
import { workRule } from "@novogent/db/schema/rules";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { eq } from "drizzle-orm";

import { testPerson } from "../access/access.fixtures";
import type { Rules, RuleSaved } from "../schemas/rules";
import { undoChange } from "./audit";
import { executePlugin } from "./channel";
import { decisionDesk } from "./decisions";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";

// Working rules through the entry a Bot's tools use: who hears which rule, who has to see a change
// and what their answer does. Hermes is one line here, whose message runs in a session.

let store: TestDatabase;
let hub: HermesHub;
let ada: string;

beforeEach(async () => {
  store = createTestDatabase();
  hub = new HermesHub({ install: { home: "unused", bin: "unused", agentDir: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  ada = botIdOf(hub, "ada");
  await testPerson(store.db, "olga", { owner: true, on: [ada] });
  for (const id of ["mert", "selin", "deniz"]) await testPerson(store.db, id, { on: [ada] });
});
afterEach(async () => {
  await hub.close();
  store.close();
});

const server = () => ({
  db: store.db,
  hermes: () => Promise.reject(new Error("Hermes is not part of this test")),
  trustedOrigins: [],
});

let turns = 0;
const tool = async (person: string, name: string, args: Record<string, unknown>) => {
  const at = { session: `s-${person}`, turn: `t-${++turns}` };
  const call = (name: string, args: Record<string, unknown>) =>
    executePlugin(
      {
        server: server(),
        markdown: () => assert.fail("Unexpected reply"),
        viewNamed: () => assert.fail("Unexpected view"),
      },
      ada,
      {
        signal: AbortSignal.timeout(10_000),
        // As a turn starts its message has no row, so only the starting proof names its writer.
        proof: async (starting) =>
          name === "work_rules" && !starting ? null : `person:${person}/1`,
        files: () => assert.fail("No files"),
      },
      { route: { kind: "tool", name }, args, ...at },
    );
  // The rules are asked for as the turn starts, before Hermes checks a first tool.
  if (name !== "work_rules") await call("check_authority", { revision: null, acts: true });
  return call(name, args);
};
const run = async <T>(person: string, action: string, input: unknown): Promise<T> => {
  const answer = await tool(person, "run_novogent_action", { action, input });
  if (!answer.ok) throw new Error(answer.error);
  const { result } = answer.body as { result: { result?: T } & T };
  return result.result ?? result;
};
const note = async (person: string): Promise<string> => {
  const answer = await tool(person, "work_rules", {});
  if (!answer.ok) throw new Error(answer.error);
  return (answer.body as { result: { text: string } }).result.text;
};
const save = (person: string, input: Record<string, unknown>) =>
  run<RuleSaved>(person, "rules.save", { title: "Prices", text: "Leave VAT out.", ...input });
const logged = () => store.db.select().from(auditEntry).where(eq(auditEntry.subject, "rule"));
const pending = () => store.db.select().from(decision).where(eq(decision.status, "pending"));
const versionOf = async (id: string) =>
  (await store.db.select().from(workRule).where(eq(workRule.id, id)))[0]?.updatedAt.getTime();
const context = () => decisionDesk({ db: store.db, hermes: server().hermes });
const person = (id: string) => ({ kind: "person" as const, id });

test("a person's own rule reaches their turns only and leaves no trace for others", async () => {
  const { id, told } = await save("mert", {});
  assert.equal(told, null);
  assert.match(await note("mert"), /Prices: Leave VAT out\./);
  for (const other of ["selin", "olga"]) assert.doesNotMatch(await note(other), /VAT/);
  assert.equal((await run<Rules>("olga", "rules.list", undefined)).rules.length, 0);
  await assert.rejects(run("olga", "rules.get", { id }));
  assert.equal((await logged()).length, 0);
  assert.equal((await pending()).length, 0);
});

test("a company rule someone else wrote holds for all but the owner until the owner answers", async () => {
  const { id, told } = await save("mert", { scope: "company", reason: "Customers ask" });
  assert.equal(told, "owner");
  assert.match(await note("selin"), /VAT/);
  assert.doesNotMatch(await note("olga"), /VAT/);
  // A second person's change joins the first's in one record against what the owner last saw.
  const updatedAt = await versionOf(id);
  await save("selin", { id, updatedAt, scope: "company", text: "Show VAT apart." });
  const [record, ...more] = await pending();
  assert.equal(more.length, 0);
  assert.ok(record);
  assert.deepEqual([record.data?.before, record.data?.askers], [null, ["mert", "selin"]]);

  await context().answer(person("olga"), { id: record.id, choice: "keep" }, true);
  assert.match(await note("olga"), /Show VAT apart/);
  assert.equal((await pending()).length, 0);
});

test("undoing puts back what the owner saw, by the record or by the change log", async () => {
  const { id } = await save("olga", { scope: "company" });
  assert.equal((await pending()).length, 0);
  await save("mert", { id, updatedAt: await versionOf(id), scope: "company", text: "Add VAT." });
  const [record] = await pending();
  assert.ok(record);
  await context().answer(person("olga"), { id: record.id, choice: "undo" }, true);
  assert.match(await note("selin"), /Leave VAT out/);

  await run("mert", "rules.remove", { id, updatedAt: await versionOf(id) });
  assert.doesNotMatch(await note("selin"), /VAT/);
  assert.match(await note("olga"), /VAT/);
  const entries = await logged();
  const latest = entries.sort((a, b) => b.at.getTime() - a.at.getTime())[0];
  assert.ok(latest);
  await undoChange(store.db, person("olga"), latest.id);
  assert.match(await note("selin"), /Leave VAT out/);
  assert.equal((await pending()).length, 0);
});

test("only an owner writes or changes a binding rule", async () => {
  await assert.rejects(save("mert", { scope: "company", binding: true }), /owner/);
  const { id } = await save("olga", { scope: "company", binding: true });
  const updatedAt = await versionOf(id);
  await assert.rejects(save("mert", { id, updatedAt, scope: "company" }), /owner/);
  await assert.rejects(run("mert", "rules.remove", { id, updatedAt }), /owner/);
  assert.match(await note("mert"), /Prices \(binding\)/);
});

test("a team's rule goes to its members, and its lead answers for it", async () => {
  await store.db.insert(orgMember).values([
    { id: "person:mert", reportsTo: "person:deniz" },
    // A team is people and at least one Bot under a lead.
    { id: "bot:elsewhere", reportsTo: "person:deniz" },
  ]);
  const team = "person:deniz";
  const { told } = await save("mert", { scope: "team", team });
  assert.equal(told, "lead");
  assert.match(await note("mert"), /VAT/);
  assert.doesNotMatch(await note("deniz"), /VAT/);
  assert.doesNotMatch(await note("selin"), /VAT/);
  await assert.rejects(save("selin", { scope: "team", team }), /not in that team/);
  const [record] = await pending();
  assert.equal(record?.forUser, "deniz");
  assert.ok(record);
  await context().answer(person("deniz"), { id: record.id, choice: "keep" });
  assert.match(await note("deniz"), /VAT/);
  // The lead's own change waits for nobody.
  assert.equal((await save("deniz", { scope: "team", team, title: "Tone" })).told, null);
});

test("a guide is named, not told, and a scope refuses more than it can hold", async () => {
  const { id } = await save("mert", { readWhen: "Before a quote", text: "Long steps." });
  const told = await note("mert");
  assert.match(told, new RegExp(`Prices: Before a quote \\(${id}\\)`));
  assert.doesNotMatch(told, /Long steps/);
  assert.match(JSON.stringify(await run("mert", "rules.get", { id })), /Long steps/);
  await assert.rejects(save("mert", { text: "x".repeat(1_600) }), /1500 characters/);
});
