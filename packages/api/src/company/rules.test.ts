import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";

import { userAppearance } from "@novogent/db/schema/appearance";
import { auditEntry, decision } from "@novogent/db/schema/company";
import { orgMember } from "@novogent/db/schema/organization";
import { workRule } from "@novogent/db/schema/rules";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { and, eq } from "drizzle-orm";

import { testConversation, testGrant, testPerson } from "../access/access.fixtures";
import { recordAuthority } from "../access/authority";
import { startNotifications } from "../push/notifier";
import type { NoteFact } from "../schemas/notifications";
import type { RuleProposed, Rules, RuleSaved } from "../schemas/rules";
import { writeTimeZone } from "./appearance";
import { undoChange } from "./audit";
import { readAutonomy, setAutonomy } from "./autonomy";
import { CardDesk, raiseCardArgs } from "./cards";
import { readInitiative, setInitiative } from "./initiative";
import type { Run } from "./callbacks";
import { executePlugin } from "./channel";
import { DecisionDesk, decisionDesk } from "./decisions";
import { publishCompany } from "./delivery";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { ApprovalsNeedAPerson } from "./policy";
import { holdRoutine } from "./routines.fixtures";
import { ruleDesk } from "./rules";

// Working rules through the entry a Bot's tools use: who hears which rule, who has to see a change
// and what their answer does. Hermes is one line here, whose message runs in a session, and for a
// routine's run it also holds that routine.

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

const noHermes = () => Promise.reject(new Error("Hermes is not part of this test"));
const server = (work?: Run) => ({
  db: store.db,
  hermes: async () => {
    if (!work) return noHermes();
    holdRoutine(hub, { profile: "ada", id: work.id });
    return hub;
  },
  trustedOrigins: [],
});

let turns = 0;
const tool = async (
  person: string | null,
  name: string,
  args: Record<string, unknown>,
  work?: Run,
) => {
  const at = {
    session: `s-${person ?? "run"}`,
    turn: `t-${++turns}`,
    ...(work ? { run: work } : {}),
  };
  const call = (name: string, args: Record<string, unknown>) =>
    executePlugin(
      {
        server: server(work),
        markdown: () => assert.fail("Unexpected reply"),
        viewNamed: () => assert.fail("Unexpected view"),
      },
      ada,
      {
        signal: AbortSignal.timeout(10_000),
        // As a turn starts its message has no row, so only the starting proof names its writer.
        proof: async (at) =>
          !person || (name === "work_rules" && at !== "starting") ? null : `person:${person}/1`,
        files: () => assert.fail("No files"),
      },
      { route: { kind: "tool", name }, args, ...at },
    );
  // Novogent records whose conversation it is before it sends the message.
  if (person) await testConversation(store.db, person, ada, at.session);
  // The rules are asked for as the turn starts, before Hermes checks a first tool. A run has no
  // message to tie, and its check asks Hermes itself (origin.test.ts).
  if (name !== "work_rules" && !work) await call("check_authority", { revision: null, acts: true });
  return call(name, args);
};

test("the nearest level of a Bot is told in its turns, and a Bot only narrows its own", async () => {
  const owner = { kind: "person", id: "olga" } as const;
  const [bot, team] = [
    { botId: ada, team: null },
    { botId: null, team: "person:olga" },
  ];
  await store.db.insert(orgMember).values([
    { id: "person:olga", reportsTo: null },
    { id: `bot:${ada}`, reportsTo: "person:olga" },
  ]);
  assert.doesNotMatch(await note("olga"), /How far you decide alone/);
  await setAutonomy(store.db, owner, team, "guided");
  for (const text of Object.values(await notes("olga"))) assert.match(text, /you work guided/);
  await setAutonomy(store.db, owner, bot, "independent");
  assert.match(await note("olga"), /work independently/);

  const self = { kind: "bot", id: ada } as const;
  await setAutonomy(store.db, self, bot, null);
  await assert.rejects(setAutonomy(store.db, self, bot, "standard"), ApprovalsNeedAPerson);
  const [narrowed] = await store.db
    .select()
    .from(auditEntry)
    .where(and(eq(auditEntry.subject, "autonomy"), eq(auditEntry.actorKind, "bot")));
  await undoChange(store.db, owner, narrowed?.id ?? "");
  assert.deepEqual(await readAutonomy(store.db, bot), { own: "independent", inherited: "guided" });
});

test("a Bot is told what it may bring up, and to sum up new ratings in turns of its manager", async () => {
  const owner = { kind: "person", id: "olga" } as const;
  assert.doesNotMatch(await note("olga"), /What you bring up/);
  await setInitiative(store.db, owner, ada, { advice: "asked", wishes: "No invoices under 100" });
  const told = await notes("olga");
  for (const text of [told.text, told.copy]) {
    assert.match(text, /Only when asked/);
    assert.match(text, /No invoices under 100/);
    assert.match(text, /a question that stops your work/);
  }

  const cards = new CardDesk(store.db, () => Promise.reject(new Error("no Hermes")));
  const { id } = await cards.raise(ada, raiseCardArgs.parse({ kind: "follow_up", title: "Bill" }));
  await cards.rate(String(id), { rating: "helpful" }, "olga");
  assert.doesNotMatch(await note("olga"), /company\.setInitiative/, "one rating tells little");
  await cards.rate(String(id), { rating: "not_helpful", reason: "small" }, "olga");
  assert.match(await note("olga"), /company\.setInitiative/);
  assert.doesNotMatch(await note(null), /company\.setInitiative/, "nobody's turn writes it");

  await setInitiative(store.db, { kind: "bot", id: ada }, ada, {
    learned: "Leave out small bills",
  });
  assert.match(await note("olga"), /Leave out small bills/);
  assert.doesNotMatch(await note("olga"), /company\.setInitiative/);
  const [entry] = await store.db
    .select()
    .from(auditEntry)
    .where(and(eq(auditEntry.subject, "initiative"), eq(auditEntry.actorKind, "bot")));
  await undoChange(store.db, owner, entry?.id ?? "");
  const { learned, wishes, advice } = await readInitiative(store.db, ada);
  assert.deepEqual([learned, wishes, advice], [null, "No invoices under 100", "asked"]);
});

test("a grant that a publication is replacing is refused as one that changes", async () => {
  const revision = randomUUID();
  const check = () => tool(null, "check_authority", { revision });
  const refused = (more = {}) => ({ ok: true, body: { result: { allowed: false, ...more } } });
  const held = Promise.withResolvers<HermesHub>();
  const publishing = publishCompany({ db: store.db, hermes: () => held.promise });
  assert.deepEqual(await check(), refused({ changing: true }));
  held.reject(new Error("Hermes went away"));
  await publishing;
  assert.deepEqual(await check(), refused());
});

const run = async <T>(
  person: string | null,
  action: string,
  input: unknown,
  work?: Run,
): Promise<T> => {
  const answer = await tool(person, "run_novogent_action", { action, input }, work);
  if (!answer.ok) throw new Error(answer.error);
  const { result } = answer.body as { result: { result?: T } & T };
  return result.result ?? result;
};
const notes = async (person: string | null, work?: Run) => {
  const answer = await tool(person, "work_rules", {}, work);
  if (!answer.ok) throw new Error(answer.error);
  return (answer.body as { result: { text: string; helper: string; copy: string } }).result;
};
const note = async (person: string | null, work?: Run) => (await notes(person, work)).text;
/** A routine of `ada`'s that runs for `person`. */
const routineOf = async (person: string): Promise<Run> => {
  await recordAuthority(store.db, { kind: "routine", botId: ada, routineId: "abc123" }, person);
  return { kind: "routine", id: "abc123" };
};
const inOrder = (text: string, ...words: string[]) => {
  const at = words.map((word) => text.indexOf(word));
  assert.ok(!at.includes(-1), text);
  assert.deepEqual(
    at,
    at.toSorted((a, b) => a - b),
    text,
  );
};
const save = (person: string, input: Record<string, unknown>) =>
  run<RuleSaved>(person, "rules.save", { title: "Prices", text: "Leave VAT out.", ...input });
const logged = () => store.db.select().from(auditEntry).where(eq(auditEntry.subject, "rule"));
const pending = () => store.db.select().from(decision).where(eq(decision.status, "pending"));
const versionOf = async (id: string) =>
  (await store.db.select().from(workRule).where(eq(workRule.id, id)))[0]?.updatedAt.getTime();
const context = () => decisionDesk({ db: store.db, hermes: server().hermes });
const person = (id: string) => ({ kind: "person" as const, id });

test("a turn's note names the company's time zone and its person's, and the kept copy names none", async () => {
  await writeTimeZone(store.db, "olga", "Europe/Istanbul");
  assert.match(await note("mert"), /works in the time zone Europe\/Istanbul/);
  assert.doesNotMatch(await note("mert"), /reads and writes times/);
  await store.db.insert(userAppearance).values({ userId: "mert", timeZone: "Asia/Tokyo" });
  const { text, helper, copy } = await notes("mert");
  for (const each of [text, helper]) assert.match(each, /Istanbul[^]*times in Asia\/Tokyo/);
  assert.doesNotMatch(copy, /Asia|Istanbul/);
  assert.doesNotMatch(await note("selin"), /Asia/);
});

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
  assert.match(await note("mert"), /## Binding\n- Prices \(for everyone\)/);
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
  await assert.rejects(save("selin", { scope: "team", team }), /neither in that team/);
  await assert.rejects(save("mert", { scope: "team", team, binding: true }), /its lead/);
  const [record] = await pending();
  assert.equal(record?.forUser, "deniz");
  assert.ok(record);
  await context().answer(person("deniz"), { id: record.id, choice: "keep" });
  assert.match(await note("deniz"), /VAT/);
  // The lead's own change waits for nobody.
  assert.equal((await save("deniz", { scope: "team", team, title: "Tone" })).told, null);
});

test("rules stand strongest first: binding from the top down, the others from the nearest up", async () => {
  // Deniz leads Mert's team, and Mert leads Ada.
  await store.db.insert(orgMember).values([
    { id: "person:mert", reportsTo: "person:deniz" },
    { id: `bot:${ada}`, reportsTo: "person:mert" },
  ]);
  await testGrant(store.db, "mert", ada, "message", "manage");
  const of = (scope: string, title: string, more = {}) => ({ scope, title, text: "x", ...more });
  await save("olga", of("company", "Everyone"));
  await save("deniz", of("team", "Upper", { team: "person:deniz" }));
  await save("mert", of("team", "Nearer", { team: "person:mert" }));
  await save("mert", of("bot", "Bot's own", { bot: ada }));
  await save("mert", of("person", "Mine"));
  await save("mert", of("team", "Bound near", { team: "person:mert", binding: true }));
  await save("deniz", of("team", "Bound high", { team: "person:deniz", binding: true }));
  const text = await note("mert");
  inOrder(text, "Bound high", "Bound near", "Mine", "Bot's own", "Nearer", "Upper", "Everyone");
  assert.match(text, /## for the team deniz leads/);
  // Somebody outside both teams still gets what holds for the Bot, and none of Mert's own.
  const other = await notes("selin");
  inOrder(other.text, "Bound high", "Bot's own", "Everyone");
  assert.doesNotMatch(other.text, /Mine/);
  // A lead above writes for a team below; the copy on disk holds nobody's own rules.
  assert.equal((await save("deniz", of("team", "Down", { team: "person:mert" }))).told, "lead");
  const { helper, copy } = await notes("mert");
  assert.match(helper, /Mine/);
  assert.doesNotMatch(copy, /- Mine/);
});

test("only whoever manages a Bot writes its rules, and they go with the Bot", async () => {
  await testGrant(store.db, "mert", ada, "message");
  await assert.rejects(save("mert", { scope: "bot", bot: ada }), /manages/);
  await testGrant(store.db, "mert", ada, "message", "manage");
  assert.equal((await save("mert", { scope: "bot", bot: ada })).told, null);
  assert.match(await note("selin"), /## for you alone\n- Prices/);
  assert.equal((await logged()).length, 1);
  await ruleDesk(store.db).forgetBot(ada);
  assert.equal((await store.db.select().from(workRule)).length, 0);
});

test("a routine follows its person's rules and proposes one, which holds once accepted", async () => {
  await save("mert", { title: "Mine" });
  const routine = await routineOf("mert");
  assert.match(await note(null, routine), /Mine/);
  const lesson = { title: "Check totals", text: "Add them twice.", reason: "One was wrong." };
  const propose = (input: object) => run<RuleProposed>(null, "rules.propose", input, routine);
  await assert.rejects(run("mert", "rules.propose", lesson), /alone/);
  await assert.rejects(run(null, "rules.save", { ...lesson, scope: "company" }, routine));

  const { decision: id, asked } = await propose({ ...lesson, scope: "company" });
  assert.equal(asked, "owner");
  assert.doesNotMatch(await note("mert"), /Check totals/);
  await assert.rejects(propose({ ...lesson, scope: "company" }), /waits/);
  await context().answer(person("olga"), { id: id ?? "", choice: "accept" }, true);
  assert.match(await note("mert"), /Check totals: Add them twice/);

  // One for the person's own work is asked of them and hidden from an owner; a no is kept.
  const own = await propose({ ...lesson, scope: "person" });
  assert.equal(own.asked, "person");
  await assert.rejects(run("olga", "company.decision", { id: own.decision }));
  await context().answer(person("mert"), { id: own.decision ?? "", choice: "decline" });
  await assert.rejects(propose({ ...lesson, scope: "person" }), /declined/);
});

test("a Bot's lesson for its own work holds at once, until a person takes it back", async () => {
  const lesson = { title: "Check totals", text: "Add them twice.", reason: "One was wrong." };
  const from = (routine: Awaited<ReturnType<typeof routineOf>>) => (input: object) =>
    run<RuleProposed>(null, "rules.propose", input, routine);

  // Somebody who may only write to the Bot does not change how it works.
  await testGrant(store.db, "mert", ada, "message", "assign");
  const guest = await from(await routineOf("mert"))(lesson);
  assert.equal(guest.asked, "owner");
  await context().answer(person("olga"), { id: guest.decision ?? "", choice: "decline" }, true);

  const routine = await routineOf("olga");
  const own = from(routine);
  const next = { ...lesson, title: "Name the source" };
  assert.deepEqual(await own(next), { decision: null, asked: null });
  assert.match(await note(null, routine), /Name the source: Add them twice/);

  // It changes its own lesson, and takes one a person took back no second time.
  const read = async () =>
    (await run<Rules>("olga", "rules.list", {})).rules.find(({ title }) => title === next.title);
  const first = await read();
  assert.ok(first);
  await own({ ...next, id: first.id, updatedAt: first.updatedAt, text: "Give the page." });
  const second = await read();
  assert.equal(second?.text, "Give the page.");
  await run("olga", "rules.remove", { id: first.id, updatedAt: second?.updatedAt });
  await assert.rejects(own(next), /declined/);
});

test("a rule nobody answers for is brought up again, once a day and then every three", async () => {
  let now = Date.now();
  const heard: NoteFact[] = [];
  const notifier = startNotifications({
    db: store.db,
    compose: () => null,
    log: () => undefined,
  } as unknown as Parameters<typeof startNotifications>[0]);
  notifier.hear = async (moment) => {
    if (moment.kind === "note") heard.push(moment.fact);
  };
  await save("mert", { scope: "company" });
  const desk = new DecisionDesk(store.db, noHermes, { now: () => now });
  const passes = async (hours: number) => {
    now += hours * 60 * 60_000;
    await desk.catchUp();
    return heard.length;
  };
  try {
    assert.equal(await passes(23), 0);
    assert.equal(await passes(2), 1);
    assert.equal(await passes(48), 1);
    assert.equal(await passes(25), 2);
    assert.deepEqual(heard[0], {
      kind: "rulesWaiting",
      botId: "",
      botName: "",
      count: 1,
      forOwner: true,
    });
  } finally {
    desk.stop();
    notifier.stop();
  }
});

test("a guide is named, not told, and a scope refuses more than it can hold", async () => {
  const { id } = await save("mert", { readWhen: "Before a quote", text: "Long steps." });
  const told = await note("mert");
  assert.match(told, new RegExp(`Prices \\(.+\\): Before a quote \\(${id}\\)`));
  assert.doesNotMatch(told, /Long steps/);
  assert.match(JSON.stringify(await run("mert", "rules.get", { id })), /Long steps/);
  await assert.rejects(save("mert", { text: "x".repeat(1_600) }), /1500 characters/);
});
