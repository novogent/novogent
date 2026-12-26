import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { BOT_RIGHTS, claimAsOwner, readAccess, type BotRight } from "@novogent/auth/bot-access";
import { user } from "@novogent/db/schema/auth";
import { goal, goalMeasurement, workLink } from "@novogent/db/schema/goals";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { botIdOf } from "../company/identity";
import { enrollmentFixture } from "../company/enrollment.fixtures";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { protectedProcedure } from "../index";
import { appRouter } from "../routers/index";
import { COMPANY_BOT_ID } from "../schemas/bot-id";
import { accessFor, accessOf } from "./access";
import { testGrant, testPerson } from "./access.fixtures";
import { standingOf } from "./authority";
import { FROM_AWAY } from "./enforce";
import { viewerOf } from "./filters";
import { ACCESS_POLICIES } from "./policies";
import { registered } from "./registry";

let store: TestDatabase;
let hub: HermesHub;
let ada: string;
let bora: string;
/** What reached Hermes: a denial leaves it empty. */
let reached: string[];

beforeEach(async () => {
  store = createTestDatabase();
  reached = [];
  hub = new HermesHub({ install: { home: "/unused", agentDir: "unused", bin: "unused" } });
  Object.assign(hub.api, {
    request: async (_method: string, path: string) => {
      reached.push(path);
      throw new Error("Hermes was asked");
    },
  });
  const bot = hub.bot.bind(hub);
  hub.bot = (name: string) => {
    reached.push(name);
    return bot(name);
  };
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  ada = botIdOf(hub, "ada");
  bora = botIdOf(hub, "bora");
  reached = [];
});
afterEach(() => store.close());

const contextOf = (session: Context["session"], bot?: Context["bot"]): Context => ({
  session,
  ...(bot ? { bot } : {}),
  db: store.db,
  trustedOrigins: [],
  hermes: async () => hub,
});

const code = async (run: Promise<unknown>) => {
  try {
    await run;
    return "allowed";
  } catch (error) {
    return error instanceof ORPCError ? String(error.code) : "allowed";
  }
};

test("a routine or a card uses the working folder as its person may, and carries no other permission", async () => {
  const owner = await testPerson(store.db, "owner", { owner: true });
  const member = await testPerson(store.db, "member", { on: [ada] });
  const forWork = async (userId: string, more: { shared?: true; outside?: true } = {}) => {
    const context = contextOf(null, {
      profile: ada,
      person: null,
      work: { userId, ...more },
    } as Context["bot"]);
    return code(call(appRouter.files.readText, { path: "plan.md" }, { context }));
  };
  // Past the access check, this Hermes has no working folder to read from.
  assert.equal(await forWork(owner.user.id), "SERVICE_UNAVAILABLE");
  assert.equal(await forWork(member.user.id), "FORBIDDEN");
  assert.equal(await forWork(owner.user.id, { shared: true }), "FORBIDDEN");
  assert.equal(await forWork(owner.user.id, { outside: true }), "FORBIDDEN");
  const own = (await accessFor({ db: store.db }, owner.user.id)).unattended();
  assert.deepEqual(
    (["files", "budget", "makeBots", "invite"] as const).map((each) => own.allows(each)),
    [true, false, false, false],
  );
});

test("every registered procedure has a policy, and one without it answers nobody", async () => {
  const all = registered(appRouter, ACCESS_POLICIES);
  assert.ok(all.length > 400);
  assert.deepEqual(
    all.filter(({ policy }) => !policy).map(({ name }) => name),
    [],
  );
  const added = protectedProcedure.handler(() => "reached");
  const [found] = registered({ added }, ACCESS_POLICIES);
  assert.equal(found?.policy, null);
  const owner = await testPerson(store.db, "owner", { owner: true });
  assert.equal(await code(call(added, undefined, { context: contextOf(owner) })), "FORBIDDEN");
});

test("a policy that reads a Bot from the input names a field the input requires", () => {
  const wrong: string[] = [];
  for (const { name, policy, procedure } of registered(appRouter, ACCESS_POLICIES)) {
    if (!policy || !["bot", "chat", "screen"].includes(policy.rule)) continue;
    const schema = procedure["~orpc"].inputSchema;
    const parsed = schema instanceof z.ZodType ? schema.safeParse({}) : null;
    const missing = new Set(parsed?.error?.issues.map((issue) => String(issue.path[0])));
    for (const at of policy.rule === "bot" ? policy.at : ["botId"])
      if (!missing.has(at)) wrong.push(`${name}: ${at}`);
  }
  assert.deepEqual(wrong, []);
});

test("a procedure whose policy leaves the filtering to its handler consults the caller", () => {
  // Helpers that take the whole context and read its access, or the signed-in person, themselves.
  // `calls.place` reads the access of the person it would ring.
  const filters =
    /\baccess\b|session\.user\.id|\bperson\.id\b|context\.person\b|\b(cardFor|lessonAtWork|readerOf|openRepeats|betweenBots|whoWorked|listTrash|restoreTrash|purgeTrash|following|matterHistory|planView|planOfStep|stopPlan|workKinds|removeKind|startKind|choicesOn|offerChoices|pressChoice|undoChoice|openFileRef|readHandedFile|readVersion|goBackTo|forgetVersions|usageOver|workCost|archivedCards|moveSeen|undoCards|answerCard|cardsOf|decisionsOf|decisionScope|onFact|notesOf|openable|replyFacts|viewerOf|writerOf|frameVersion|recorded|roomFor|activeRoom|searchRoster|readReadiness|download)\(context|context\.enrollment\.|\bcalls\.place\(/;
  const unread = registered(appRouter, ACCESS_POLICIES).filter(
    ({ policy, procedure }) =>
      policy?.rule === "filtered" && !filters.test(String(procedure["~orpc"].handler)),
  );
  assert.deepEqual(
    unread.map(({ name }) => name),
    [],
  );
});

/** What names a Bot to every account on purpose: who made a thing the whole company uses. */
const NAMES_A_BOT = [
  /^views\.(list|save|remove)$/,
  /^templates\.company$/, // the template's own Bots, which are no Bots of the company
  /^company\.policy$/, // the review Bot, in the rules every Bot and person works under
  /^memory\.service$/, // the Bot that keeps the company's memory
];

test("no answer every account reads names a Bot, except the maker of a shared thing", () => {
  const names = registered(appRouter, ACCESS_POLICIES).flatMap(({ name, policy, procedure }) => {
    const schema = procedure["~orpc"].outputSchema;
    if (policy?.rule !== "account" || !(schema instanceof z.ZodType)) return [];
    const shape = JSON.stringify(z.toJSONSchema(schema, { unrepresentable: "any" }));
    const pattern = JSON.stringify(COMPANY_BOT_ID.source).slice(1, -1);
    return shape.includes(pattern) || /"(by|botId)":\{/.test(shape) ? [name] : [];
  });
  assert.ok(names.includes("views.list"), "the search finds an answer that names a Bot");
  assert.deepEqual(
    names.filter((name) => !NAMES_A_BOT.some((known) => known.test(name))),
    [],
  );
});

test("goals stay the company's, and leave out the work and the name of a Bot the reader may not see", async () => {
  const mert = await testPerson(store.db, "mert", { on: [ada] });
  const unit = "USD";
  await store.db.insert(goal).values({ id: "goal-aaaaaa", title: "Revenue", target: 10, unit });
  await store.db.insert(goalMeasurement).values({
    id: "measured-1",
    goalId: "goal-aaaaaa",
    value: 4,
    unit,
    sourceFile: `bots/${bora}/revenue.md`,
    note: "A private note",
    actorKind: "bot",
    actorId: bora,
  });
  const link = { goalId: "goal-aaaaaa", projectId: null };
  await store.db.insert(workLink).values([
    { ...link, cardId: "t-1", title: "Seen", assignee: ada, assignedBy: bora },
    { ...link, cardId: "t-2", title: "Private", assignee: bora, assignedBy: ada },
  ]);
  const context = contextOf(mert);
  const state = await call(appRouter.goals.state, undefined, { context });
  assert.equal(state.goals[0]?.thisWeek?.value, 4);
  assert.deepEqual(
    state.goals[0]?.work.map(({ title, assignedBy }) => [title, assignedBy]),
    [["Seen", null]],
  );
  const scorecard = await call(appRouter.reports.scorecard, {}, { context });
  assert.equal(scorecard.lines[0]?.thisWeek?.value, 4);
  for (const answer of [state, scorecard]) {
    const text = JSON.stringify(answer);
    assert.ok(!text.includes(bora) && !/private/i.test(text));
  }
});

test("each right stands alone, and any of them makes the Bot visible", async () => {
  await testPerson(store.db, "mert");
  for (const right of BOT_RIGHTS) {
    await testGrant(store.db, "mert", ada, right);
    const access = await accessFor({ db: store.db }, "mert");
    const held = (one: BotRight) => access.may(ada, one);
    assert.deepEqual(BOT_RIGHTS.filter(held), [right]);
    assert.equal(access.sees(ada), true);
    assert.equal(access.sees(bora), false);
  }
});

test("a message to an unassigned Bot stops before Hermes and reads like an unknown Bot", async () => {
  const mert = await testPerson(store.db, "mert");
  await testGrant(store.db, "mert", bora, "assign");
  const send = (botId: string) =>
    call(appRouter.bots.send, { botId, text: "hello" }, { context: contextOf(mert) });
  const unknown = `b~${"0".repeat(32)}`;
  const refusals = await Promise.all(
    [ada, unknown].map((botId) =>
      send(botId).then(
        () => null,
        (error: ORPCError<string, unknown>) => [error.code, error.message],
      ),
    ),
  );
  assert.deepEqual(refusals[0], ["NOT_FOUND", "No such Bot."]);
  assert.deepEqual(refusals[0], refusals[1]);
  // Work may be given to Bora, and that does not open its chat.
  assert.equal(await code(send(bora)), "FORBIDDEN");
  assert.equal(await code(send("ada")), "BAD_REQUEST");
  assert.deepEqual(reached, []);
  const read = () =>
    call(appRouter.bots.history, { botId: ada, limit: 10 }, { context: contextOf(mert) });
  assert.equal(await code(read()), "NOT_FOUND");
  assert.deepEqual(reached, []);
  await testGrant(store.db, "mert", ada, "message");
  await assert.rejects(read());
  assert.notDeepEqual(reached, [], "the same call with the right is Hermes's to answer");
});

test("rights are read for every call, so an old session keeps none that were taken away", async () => {
  const owner = await testPerson(store.db, "owner", { owner: true });
  const audit = () => code(call(appRouter.company.audit, {}, { context: contextOf(owner) }));
  assert.equal(await audit(), "allowed");
  await store.db.update(user).set({ superadmin: null }).where(eq(user.id, "owner"));
  assert.equal(await audit(), "FORBIDDEN");
  await store.db.delete(user).where(eq(user.id, "owner"));
  assert.equal(await audit(), "UNAUTHORIZED");
});

test("an owner has every right on every Bot, and hears only from those they use", async () => {
  await testPerson(store.db, "owner", { owner: true });
  await testPerson(store.db, "mert");
  const read = () => accessFor({ db: store.db }, "owner");
  const access = await read();
  assert.ok(BOT_RIGHTS.every((right) => access.may(ada, right)));
  assert.equal(access.uses(ada), false);
  await claimAsOwner(store.db, "owner", ada);
  assert.equal((await read()).uses(ada), true);
  // The right that counts a second person at the Bot is written by their first words, not before.
  assert.equal((await readAccess(store.db, "owner")).get(bora)?.message, false);
});

test("a Bot acts with the rights of the person who asked", async () => {
  const mert = await testPerson(store.db, "mert");
  await testGrant(store.db, "mert", ada, "message");
  const asked = contextOf(null, { profile: ada, person: mert.user });
  const list = (botId: string, context: Context) =>
    code(call(appRouter.routines.list, { botId }, { context }));
  assert.equal(await list(bora, asked), "NOT_FOUND");
  assert.equal(await list(ada, asked), "FORBIDDEN");
  await testGrant(store.db, "mert", ada);
  assert.equal(await list(ada, asked), "FORBIDDEN");
});

test("a turn nobody asked for reads what the Bot is set to, and no work, not even its own", async () => {
  const olga = await testPerson(store.db, "olga", { owner: true, on: [ada] });
  const alone = contextOf(null, { profile: ada, person: null });
  const read = (botId: string) => code(call(appRouter.botAdmin.get, { botId }, { context: alone }));
  assert.equal(await read(ada), "allowed");
  assert.equal(await read(bora), "NOT_FOUND");
  for (const refused of [
    call(appRouter.routines.list, { botId: ada }, { context: alone }),
    call(appRouter.board.list, undefined, { context: alone }),
    call(appRouter.company.decisions, {}, { context: alone }),
    call(appRouter.reports.state, {}, { context: alone }),
  ])
    assert.equal(await code(refused), "FORBIDDEN");
  const nobody = await accessOf(alone);
  assert.ok(nobody);
  assert.equal(nobody.may(ada, "assign"), false);
  // With one account, only a run or a turn that acts for them reads what is kept for them.
  assert.equal(await viewerOf(store.db, nobody), null);
  const asked = await accessOf(contextOf(null, { profile: ada, person: olga.user }));
  const routine = await accessOf(
    contextOf(null, { profile: ada, person: null, work: { userId: "olga" } }),
  );
  assert.ok(asked && routine);
  assert.equal(await viewerOf(store.db, asked), "olga");
  assert.equal(await viewerOf(store.db, routine), "olga");
});

test("an owner's routine manages every Bot, and one with outside words or shared readers does not", async () => {
  await testPerson(store.db, "olga", { owner: true });
  await testGrant(store.db, "olga", ada, "assign", "share");
  const work = { userId: "olga" } as const;
  const caller = { profile: ada, person: null, work };
  const instruct = (context: Context) =>
    code(call(appRouter.botAdmin.setInstructions, { botId: ada, soul: "Be brief" }, { context }));
  const outside = contextOf(null, { ...caller, work: { ...work, outside: true } });
  const shared = contextOf(null, { ...caller, work: { ...work, shared: true } });
  assert.equal(await instruct(outside), "FORBIDDEN");
  assert.equal(await instruct(shared), "FORBIDDEN");
  assert.deepEqual(reached, []);
  assert.notEqual(await instruct(contextOf(null, caller)), "FORBIDDEN");
  // What a shared conversation starts runs later with no more than outside work has.
  assert.deepEqual(standingOf(shared), { userId: "olga", outside: true });
  const routine = await accessOf(contextOf(null, caller));
  assert.equal(routine?.may(bora, "manage"), true);
  assert.equal(routine?.owner, false);
  await testGrant(store.db, "olga", ada, "assign", "share", "manage");
  assert.equal(await instruct(outside), "FORBIDDEN", "not even by name");
  assert.notEqual(await instruct(shared), "FORBIDDEN");
});

test("a Bot on another computer acts on the Bots there, and never as an owner", async (t) => {
  const { db, owner, installations, connect, roster } = await enrollmentFixture(t);
  await installations.attachRemote(connect());
  const [main, far] = (await roster()).map((bot) => bot.id);
  assert.ok(main && far);
  await testGrant(db, owner.user.id, main, ...BOT_RIGHTS);
  await testGrant(db, owner.user.id, far, ...BOT_RIGHTS);
  const as = (profile: string): Context => ({
    session: null,
    bot: { profile, person: owner.user },
    db,
    trustedOrigins: [],
    hermes: async () => hub,
  });
  const there = await accessOf(as(far));
  const here = await accessOf(as(main));
  assert.ok(there && here);
  assert.equal(there.may(far, "manage"), true);
  assert.equal(there.sees(main), false);
  assert.equal(there.owner, false);
  assert.equal(here.may(far, "assign"), true);
  assert.equal(here.owner, true);
  const audit = (profile: string) => call(appRouter.company.audit, {}, { context: as(profile) });
  await assert.rejects(audit(far), { message: FROM_AWAY });
  assert.equal(await code(audit(main)), "allowed");
});
