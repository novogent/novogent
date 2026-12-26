import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";

import { testPerson } from "../access/access.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { ServerContext } from "../context";
import { appRouter } from "../routers";
import type { BroughtLine } from "../schemas/bring-over";

// The company's memory is off here, so facts go to a guide only the person has.

let store: TestDatabase;
let hub: HermesHub;
let ada: string;
beforeEach(async () => {
  store = createTestDatabase();
  hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  ada = botIdOf(hub, "ada");
});
afterEach(async () => {
  await hub.close();
  store.close();
});

const server = (): ServerContext => ({
  db: store.db,
  trustedOrigins: [],
  hermes: async () => {
    throw new Error("Nothing here asks Hermes.");
  },
});
const names = { styles: "How I want work done", facts: "About me", factsWhen: "who I am matters" };
const LINES: BroughtLine[] = [
  { kind: "fact", text: "Runs a print shop." },
  { kind: "fact", text: "Works with Mia." },
  { kind: "style", text: "Short answers first." },
  { kind: "skill", name: "quote", description: "When a price is asked", body: "Read the order." },
];

test("what a person keeps is theirs alone, and one undo takes all of it back", async () => {
  const mert = await testPerson(store.db, "mert");
  const ece = await testPerson(store.db, "ece");
  const as = { context: { ...server(), session: mert } };
  const kept = await call(
    appRouter.bringOver.keep,
    // Somebody without the right to manage the Bot keeps the rest.
    { lines: LINES, botId: ada, names },
    as,
  );
  assert.deepEqual(kept, {
    counts: { facts: 2, styles: 1, skills: 0, routines: 0 },
    left: [{ index: 3, why: "rights" }],
  });
  const { rules } = await call(appRouter.rules.list, undefined, as);
  assert.deepEqual(rules.map(({ title, scope }) => [title, scope]).sort(), [
    ["About me", "person"],
    ["How I want work done", "person"],
  ]);
  const others = await call(appRouter.rules.list, undefined, {
    context: { ...server(), session: ece },
  });
  assert.deepEqual(others.rules, []);
  const known = await call(
    appRouter.bringOver.known,
    { facts: ["works with mia", "Has a dog."], styles: ["Short answers first."] },
    as,
  );
  assert.deepEqual(known, { facts: ["Works with Mia.", null], styles: ["Short answers first."] });

  assert.deepEqual(await call(appRouter.bringOver.undo, undefined, as), { changed: 0, waiting: 0 });
  assert.deepEqual((await call(appRouter.rules.list, undefined, as)).rules, []);
  assert.equal((await call(appRouter.bringOver.state, undefined, as)).last, null);
  await assert.rejects(call(appRouter.bringOver.undo, undefined, as), { code: "NOTHING_KEPT" });
});

test("a rule changed since stays, and the undo says so", async () => {
  const as = { context: { ...server(), session: await testPerson(store.db, "mert") } };
  await call(appRouter.bringOver.keep, { lines: LINES.slice(0, 3), names }, as);
  const { rules } = await call(appRouter.rules.list, undefined, as);
  const style = rules.find(({ title }) => title === names.styles);
  assert.ok(style);
  // A second write in the same millisecond would carry the version the import noted.
  await new Promise((resolve) => setTimeout(resolve, 5));
  await call(
    appRouter.rules.save,
    { id: style.id, updatedAt: style.updatedAt, title: style.title, text: "Long answers." },
    as,
  );
  assert.deepEqual(await call(appRouter.bringOver.undo, undefined, as), { changed: 1, waiting: 0 });
  const after = await call(appRouter.rules.list, undefined, as);
  assert.deepEqual(
    after.rules.map(({ text }) => text),
    ["Long answers."],
  );
});

test("a Bot's sorting waits for the person, without a key in it", async () => {
  const mert = await testPerson(store.db, "mert", { on: [ada] });
  const asBot = {
    context: { ...server(), session: null, bot: { profile: ada, person: mert.user } },
  };
  const lines: BroughtLine[] = [
    { kind: "fact", text: "Runs a print shop." },
    { kind: "fact", text: "The wifi password: tulip77" },
  ];
  const sorted = await call(appRouter.bringOver.sort, { lines }, asBot);
  assert.equal(sorted.leftOut, 1);
  await assert.rejects(call(appRouter.bringOver.keep, { lines, names }, asBot), {
    code: "UNAUTHORIZED",
  });
  const as = { context: { ...server(), session: mert } };
  const { draft, last } = await call(appRouter.bringOver.state, undefined, as);
  assert.deepEqual(draft?.lines, lines.slice(0, 1));
  assert.equal(draft?.botId, ada);
  assert.equal(last, null);
  assert.deepEqual((await call(appRouter.rules.list, undefined, as)).rules, []);
  // Lines pasted beside it are another matter, and so is a draft that this one replaced.
  await call(appRouter.bringOver.keep, { lines: LINES.slice(2, 3), names }, as);
  assert.ok(draft);
  await call(appRouter.bringOver.leave, { draft: draft.at - 1 }, as);
  assert.ok((await call(appRouter.bringOver.state, undefined, as)).draft);
  await call(appRouter.bringOver.keep, { lines: draft.lines, names, draft: draft.at }, as);
  assert.equal((await call(appRouter.bringOver.state, undefined, as)).draft, null);
});
