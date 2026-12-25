import assert from "node:assert/strict";
import { test } from "node:test";

import { chatWait } from "@novogent/db/schema/chat-waits";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { testConversation, testPerson } from "../access/access.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { appRouter } from "./index";

const TOPIC = "20261225_101010_abcdef";

test("a wait is changed and ended by whoever asked for it, and only their chat shows it", async (t) => {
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
  await testConversation(store.db, "deniz", ada, TOPIC, false);
  await store.db.insert(chatWait).values({
    id: "wait-1",
    botId: ada,
    topic: TOPIC,
    userId: "deniz",
    condition: { kind: "time" },
    label: "the call",
    next: "Write the notes",
    until: new Date(Date.now() + 3_600_000),
  });
  const as = (session: typeof deniz) => ({
    context: { session, db: store.db, trustedOrigins: [], hermes: async () => hub },
  });
  const { waits } = appRouter;
  const chat = { botId: ada, topic: TOPIC };

  const shown = await call(waits.list, chat, as(deniz));
  assert.deepEqual(
    shown.waits.map(({ id, kind, state, mine }) => [id, kind, state, mine]),
    [["wait-1", "time", "waiting", true]],
  );
  await assert.rejects(call(waits.list, chat, as(mert)));
  await assert.rejects(call(waits.cancel, { ...chat, id: "wait-1" }, as(mert)));
  await assert.rejects(call(waits.bringBack, { ...chat, id: "wait-1" }, as(mert)));
  const everywhere = await call(waits.all, undefined, as(deniz));
  assert.deepEqual(
    everywhere.waits.map(({ id, topic }) => [id, topic]),
    [["wait-1", TOPIC]],
  );
  assert.deepEqual((await call(waits.all, undefined, as(mert))).waits, []);

  const until = new Date(Date.now() + 7_200_000);
  const moved = await call(
    waits.change,
    { ...chat, id: "wait-1", until: until.toISOString() },
    as(deniz),
  );
  assert.equal(moved.until, until.getTime());
  await call(waits.cancel, { ...chat, id: "wait-1" }, as(deniz));
  const after = await call(waits.list, chat, as(deniz));
  assert.deepEqual([after.waits.length, after.ended[0]?.end], [0, "canceled"]);

  await assert.rejects(
    call(waits.set, { condition: { kind: "time" }, label: "x", next: "y" }, as(deniz)),
    (error: unknown) => error instanceof ORPCError && error.code === "BAD_REQUEST",
    "a wait is set by a Bot in its chat",
  );
});
