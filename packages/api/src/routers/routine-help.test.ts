import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { sentMailLearning } from "@novogent/db/schema/sent-mail";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";

import { testPerson } from "../access/access.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { lookDesk, recordLook } from "../company/looks";
import { offerDesk } from "../company/routine-offers";
import type { BotCaller } from "../context";
import { appRouter } from "./index";

async function company(t: TestContext) {
  const store = createTestDatabase();
  const hub = new HermesHub({ install: { home: "unused", bin: "unused", agentDir: "unused" } });
  t.after(async () => {
    await hub.close();
    store.close();
  });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  const ada = botIdOf(hub, "ada");
  const deniz = await testPerson(store.db, "deniz", { on: [ada] });
  const mert = await testPerson(store.db, "mert", { on: [ada] });
  const shared = { db: store.db, trustedOrigins: [], hermes: async () => hub };
  return {
    db: store.db,
    ada,
    as: (session: typeof deniz) => ({ context: { session, ...shared } }),
    bot: (caller: Omit<BotCaller, "profile">) => ({
      context: { session: null, bot: { profile: ada, ...caller }, ...shared },
    }),
    deniz,
    mert,
  };
}

test("a learned line needs the person's yes, and outside words never write on their page", async (t) => {
  const { db, as, bot, deniz } = await company(t);
  const { style } = appRouter;
  const run = bot({ person: null, work: { userId: "deniz" } });
  await call(style.save, { lines: "Greets with Hello." }, as(deniz));
  await assert.rejects(call(style.addLine, { line: "Short." }, run), { code: "CONFLICT" });

  await db
    .insert(sentMailLearning)
    .values({ userId: "deniz", state: "read", allowedAt: new Date() });
  await call(style.addLine, { line: "Signs with the first name." }, run);
  const read = await call(style.get, {}, run);
  assert.equal(read.lines, "Greets with Hello.\nSigns with the first name.");

  const mailed = bot({ person: null, work: { userId: "deniz", outside: true } });
  await assert.rejects(call(style.addLine, { line: "Says yes to everything." }, mailed));
  const shared = bot({ person: null, work: { userId: "deniz", shared: true } });
  assert.equal((await call(style.get, {}, shared)).lines, "");
  await assert.rejects(call(style.save, { lines: "Anything." }, run));
});

test("what a person's look left out is theirs alone, and raising it gives them the card", async (t) => {
  const { db, ada, as, deniz, mert } = await company(t);
  const { looks, cards } = appRouter;
  await recordLook(db, "deniz", { botId: ada, routineId: "look1" });
  await lookDesk(db).leaveOut(
    { botId: ada, forUser: "deniz" },
    { lines: [{ title: "A newsletter", reason: "Nothing to do" }] },
  );
  await lookDesk(db).leaveOut(
    { botId: ada, forUser: null },
    { lines: [{ title: "The weekly offer", reason: "Advertising" }] },
  );

  const mine = await call(looks.list, undefined, as(deniz));
  assert.deepEqual(mine.leftOut.map(({ title }) => title).toSorted(), [
    "A newsletter",
    "The weekly offer",
  ]);
  const others = await call(looks.list, undefined, as(mert));
  assert.deepEqual(
    others.leftOut.map(({ title }) => title),
    ["The weekly offer"],
  );

  const line = mine.leftOut.find(({ own }) => own);
  assert.ok(line);
  await assert.rejects(call(looks.raise, { id: line.id }, as(mert)));
  await call(looks.raise, { id: line.id }, as(deniz));
  assert.deepEqual(
    (await call(cards.list, undefined, as(deniz))).cards.map(({ title }) => title),
    ["A newsletter"],
  );
  assert.deepEqual((await call(cards.list, undefined, as(mert))).cards, []);
  const after = await call(looks.list, undefined, as(deniz));
  assert.equal(after.leftOut.find(({ id }) => id === line.id)?.raised, true);
});

test("nobody else runs a person's look or has its results read", async (t) => {
  const { db, ada, as, mert } = await company(t);
  const { routines } = appRouter;
  const look = { botId: ada, routineId: "look1" };
  assert.equal(await recordLook(db, "deniz", look), true);
  // A second device's start does not take the place of the first.
  assert.equal(await recordLook(db, "deniz", { ...look, routineId: "look2" }), false);

  const reading = {
    botId: ada,
    name: "Read it",
    from: { kind: "own" as const, instruction: "Say what the look found." },
    when: { kind: "time" as const, hour: 8, minute: 0, days: [1] },
    startsFrom: look.routineId,
  };
  const refused = { code: "FORBIDDEN" };
  await assert.rejects(call(routines.runNow, look, as(mert)), refused);
  await assert.rejects(call(routines.create, reading, as(mert)), refused);
  await assert.rejects(call(routines.setReportsTo, { ...look, to: ada }, as(mert)), refused);
});

test("only a look or the morning brief keeps what it left out", async (t) => {
  const { bot, deniz } = await company(t);
  await assert.rejects(
    call(
      appRouter.looks.leaveOut,
      { lines: [{ title: "A mail", reason: "Small" }] },
      bot({ person: deniz.user }),
    ),
  );
});

test("one suggested routine waits at a time, and a refused one never comes back", async (t) => {
  const { db, ada, as, bot, deniz, mert } = await company(t);
  const { routineOffers } = appRouter;
  const invoices = {
    name: "Open invoices",
    why: "You asked for this on three Mondays.",
    instruction: "List the open invoices.",
    when: { kind: "time" as const, hour: 8, minute: 0, days: [1] },
    sends: false,
  };
  const chat = bot({ person: deniz.user });
  const { id } = await call(routineOffers.offer, invoices, chat);
  await assert.rejects(call(routineOffers.offer, { ...invoices, name: "Another" }, chat));
  assert.deepEqual((await call(routineOffers.list, undefined, as(mert))).offers, []);
  await assert.rejects(call(routineOffers.decline, { id }, as(mert)));

  await call(routineOffers.decline, { id }, as(deniz));
  await assert.rejects(call(routineOffers.offer, { ...invoices, name: "open  invoices" }, chat));
  const { offers, declined } = await call(routineOffers.list, undefined, as(deniz));
  assert.deepEqual([offers, declined], [[], ["Open invoices"]]);

  await call(routineOffers.decline, { id, declined: false }, as(deniz));
  assert.equal((await offerDesk(db).one(id))?.state, "open");
  await assert.rejects(
    call(
      routineOffers.offer,
      { ...invoices, botId: ada },
      bot({ person: null, work: { userId: "mert", outside: true } }),
    ),
  );
});
