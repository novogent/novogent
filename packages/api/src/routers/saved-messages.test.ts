import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { testGrant, testPerson } from "../access/access.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { SAVED_MAX } from "../schemas/saved-messages";
import { appRouter } from "./index";

let store: TestDatabase;
let ada: string;
beforeEach(async () => {
  store = createTestDatabase();
  const hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  ada = botIdOf(hub, "ada");
});
afterEach(() => store.close());

const as = (session: Context["session"]) => ({
  context: {
    session,
    db: store.db,
    trustedOrigins: [],
    hermes: () => Promise.reject(new Error("Saved messages never reach Hermes")),
  } satisfies Context,
});

const refusedAs = (code: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === code;

const { saved } = appRouter;
const names = async (who: ReturnType<typeof as>) =>
  (await call(saved.list, undefined, who)).messages.map(({ name }) => name);

test("a person keeps, orders, changes, deletes and puts back their own", async () => {
  const deniz = as(await testPerson(store.db, "deniz", { on: [ada] }));
  const mert = as(await testPerson(store.db, "mert", { on: [ada] }));
  const first = await call(saved.save, { name: "Tone", text: "Check the tone", botId: ada }, deniz);
  const second = await call(
    saved.save,
    { name: "Short", text: "Keep it short", botId: null },
    deniz,
  );
  assert.deepEqual(await names(deniz), ["Short", "Tone"]);
  assert.deepEqual(await names(mert), []);

  await call(saved.order, { ids: [first.id, second.id] }, deniz);
  await call(saved.change, { id: first.id, name: "Spelling and tone" }, deniz);
  assert.deepEqual(await names(deniz), ["Spelling and tone", "Short"]);
  await assert.rejects(call(saved.remove, { id: first.id }, mert), refusedAs("NOT_FOUND"));

  const [kept] = (await call(saved.list, undefined, deniz)).messages;
  assert.ok(kept);
  await call(saved.remove, { id: kept.id }, deniz);
  const { name, text, botId, shared, position } = kept;
  const back = await call(saved.save, { name, text, botId, shared, position }, deniz);
  assert.deepEqual(await names(deniz), ["Spelling and tone", "Short"]);

  await testGrant(store.db, "deniz", ada);
  await call(saved.change, { id: back.id, name: "Tone", botId: ada }, deniz);
  assert.deepEqual(await names(deniz), ["Tone", "Short"]);
  await assert.rejects(
    call(saved.change, { id: second.id, botId: ada }, deniz),
    refusedAs("NOT_FOUND"),
  );
});

test("only an owner offers one to everyone, and a Bot's reaches whoever talks with it", async () => {
  const owner = as(await testPerson(store.db, "lale", { owner: true }));
  const deniz = as(await testPerson(store.db, "deniz", { on: [ada] }));
  const mert = as(await testPerson(store.db, "mert"));
  const given = { name: "House style", text: "Use the house style", botId: null, shared: true };
  await assert.rejects(call(saved.save, given, deniz), refusedAs("FORBIDDEN"));
  const all = await call(saved.save, given, owner);
  await call(saved.save, { ...given, name: "For Ada", botId: ada }, owner);
  assert.deepEqual(await names(deniz), ["For Ada", "House style"]);
  assert.deepEqual(await names(mert), ["House style"]);
  await assert.rejects(
    call(saved.change, { id: all.id, shared: false }, deniz),
    refusedAs("NOT_FOUND"),
  );
});

test("one more than the list holds is refused", async () => {
  const deniz = as(await testPerson(store.db, "deniz"));
  for (let index = 0; index < SAVED_MAX; index++)
    await call(saved.save, { name: `${index}`, text: "Words", botId: null }, deniz);
  await assert.rejects(
    call(saved.save, { name: "More", text: "Words", botId: null }, deniz),
    refusedAs("CONFLICT"),
  );
});
