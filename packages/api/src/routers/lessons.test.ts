import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import type { Session } from "@novogent/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { call } from "@orpc/server";

import { testPerson } from "../access/access.fixtures";
import type { ServerContext } from "../context";
import { appRouter } from "../routers";
import { LESSON_RULES_MAX } from "../schemas/lessons";

// Without Hermes and with the company's memory off: rules, refusals and who may see a lesson.

let store: TestDatabase;
beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

const ada = `b~${"a".repeat(32)}`;
const server = (): ServerContext => ({
  db: store.db,
  trustedOrigins: [],
  hermes: async () => {
    throw new Error("Nothing here asks Hermes.");
  },
});
const as = (session: Session) => ({ context: { ...server(), session } });
const asBot = (session: Session) => ({
  context: { ...server(), session: null, bot: { profile: ada, person: session.user } },
});
const rule = (title: string) => ({
  kind: "rule" as const,
  title,
  text: "Ask for the order number before anything else.",
  source: 0,
  place: "Returns",
  quote: "Always ask for the order number first.",
});
const handOver = (session: Session) =>
  call(
    appRouter.lessons.start,
    {
      botId: ada,
      note: "Only returns",
      from: {
        kind: "new",
        sources: [{ kind: "page", url: "https://me:tulip77@www.example.com/returns" }],
      },
    },
    as(session),
  );

test("a rule a Bot found holds only once the person ticks it, and an undo makes it wait again", async () => {
  const mert = await testPerson(store.db, "mert", { on: [ada] });
  const { id } = await handOver(mert);
  const [open] = await call(appRouter.lessons.open, undefined, asBot(mert));
  assert.equal(open?.id, id);
  assert.equal(open?.note, "Only returns");
  assert.deepEqual(open?.sources, [
    { kind: "page", name: "example.com", path: null, url: "https://www.example.com/returns" },
  ]);

  const kept = await call(
    appRouter.lessons.keep,
    { lesson: id, items: [rule("Returns")] },
    asBot(mert),
  );
  assert.deepEqual(kept, { kept: 1, refused: [] });
  const ended = await call(
    appRouter.lessons.finish,
    { lesson: id, leftOut: [{ what: "The price page", why: "signIn" }] },
    asBot(mert),
  );
  assert.deepEqual(ended, { shown: true, recording: null });
  const rules = async () => (await call(appRouter.rules.list, undefined, as(mert))).rules;
  assert.deepEqual(await rules(), [], "it holds for nobody yet");

  const card = await call(appRouter.lessons.get, { lesson: id }, as(mert));
  assert.equal(card.finished, true);
  assert.deepEqual(card.leftOut, [{ what: "The price page", why: "signIn" }]);
  const [item] = card.items;
  assert.ok(item);
  assert.deepEqual(
    [item.title, item.state, item.place, item.quote],
    ["Returns", "waits", "Returns", "Always ask for the order number first."],
  );
  const ticked = { lesson: id, items: [item.id] };
  await assert.rejects(call(appRouter.lessons.acceptRules, ticked, asBot(mert)), {
    code: "UNAUTHORIZED",
  });
  assert.deepEqual(await call(appRouter.lessons.acceptRules, ticked, as(mert)), {
    accepted: 1,
    left: 0,
    why: null,
  });
  const [saved] = await rules();
  assert.ok(saved);
  assert.deepEqual([saved.title, saved.scope], ["Returns", "person"]);
  const taught = await call(appRouter.lessons.taught, { rule: saved.id }, as(mert));
  assert.deepEqual(
    [taught?.lesson, taught?.quote, taught?.again],
    [id, "Always ask for the order number first.", true],
  );

  await call(appRouter.lessons.undo, { item: item.id }, as(mert));
  assert.deepEqual(await rules(), []);
  const after = await call(appRouter.lessons.get, { lesson: id }, as(mert));
  assert.equal(after.items[0]?.state, "waits");
});

test("a key, an eleventh rule and a source nobody gave are refused, and the rest stays", async () => {
  const mert = await testPerson(store.db, "mert", { on: [ada] });
  const { id } = await handOver(mert);
  const items = [
    { ...rule("Wifi"), text: "The wifi password: tulip77" },
    { ...rule("Elsewhere"), source: 4 },
    ...Array.from({ length: LESSON_RULES_MAX + 1 }, (_, at) => rule(`Rule ${at + 1}`)),
    { kind: "fact" as const, text: "The shop opens at nine.", source: 0 },
  ];
  const { kept, refused } = await call(appRouter.lessons.keep, { lesson: id, items }, asBot(mert));
  assert.equal(kept, LESSON_RULES_MAX);
  assert.deepEqual(
    refused.map(({ index, why }) => [index, why]),
    [
      [0, "secret"],
      [1, "source"],
      [2 + LESSON_RULES_MAX, "rules"],
      [3 + LESSON_RULES_MAX, "memory"],
    ],
  );
});

test("a lesson is its person's alone", async () => {
  const mert = await testPerson(store.db, "mert", { on: [ada] });
  const ece = await testPerson(store.db, "ece", { on: [ada] });
  const { id } = await handOver(mert);
  await assert.rejects(call(appRouter.lessons.get, { lesson: id }, as(ece)), { code: "NOT_FOUND" });
  await assert.rejects(
    call(appRouter.lessons.keep, { lesson: id, items: [rule("Returns")] }, asBot(ece)),
    { code: "NOT_FOUND" },
  );
  assert.deepEqual(await call(appRouter.lessons.open, undefined, asBot(ece)), []);
});
