import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import type { Session } from "@novogent/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { testConversation, testPerson } from "../access/access.fixtures";
import { ColleagueDesk } from "../company/colleagues";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context, ServerContext } from "../context";
import { appRouter } from "./index";

const HOUR = 3_600_000;
const TOPIC = "20261225_101010_abcdef";

let store: TestDatabase;
let hub: HermesHub;
let ada: string;
beforeEach(async () => {
  store = createTestDatabase();
  hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  ada = botIdOf(hub, "ada");
});
afterEach(() => {
  hub.close();
  store.close();
});

const server = (): ServerContext => ({
  db: store.db,
  trustedOrigins: [],
  hermes: () => Promise.reject(new Error("Requests never reach Hermes")),
});
const as = (session: Session) => ({ context: { ...server(), session } satisfies Context });

const refusedAs = (code: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === code;

const request = (people: string[], due = Date.now() + 48 * HOUR) => ({
  people,
  title: "Sales figures for November",
  prompt: "Look up the sales in November and write them as a table.",
  due: new Date(due).toISOString(),
});

test("two answer, one declines, and only what they sent reaches the author", async () => {
  const { colleagues } = appRouter;
  const author = await testPerson(store.db, "deniz", { on: [ada] });
  const deniz = as(author);
  const mert = as(await testPerson(store.db, "mert", { on: [ada] }));
  const ece = as(await testPerson(store.db, "ece"));
  const can = as(await testPerson(store.db, "can"));
  const { people } = await call(colleagues.people, undefined, deniz);
  assert.deepEqual(
    people.map(({ id }) => id),
    ["can", "ece", "mert"],
  );
  const { id } = await call(colleagues.ask, request(["mert", "ece", "can"]), deniz);

  // A topic the person is not in is refused; their own is taken, and the author reads only the state.
  await assert.rejects(
    call(colleagues.accept, { id, botId: ada, topic: TOPIC }, mert),
    refusedAs("NOT_FOUND"),
  );
  await testConversation(store.db, "mert", ada, TOPIC);
  await call(colleagues.accept, { id, botId: ada, topic: TOPIC }, mert);
  const states = async (caller: { context: Context }) =>
    (await call(colleagues.sent, undefined, caller)).requests[0]?.answers.map(
      ({ person, state, text }) => [person.id, state, text],
    );
  assert.deepEqual(await states(deniz), [
    ["can", "waiting", null],
    ["ece", "waiting", null],
    ["mert", "accepted", null],
  ]);

  await call(colleagues.share, { id, text: "120 orders" }, mert);
  await call(colleagues.share, { id, text: "80 orders" }, ece);
  await call(colleagues.decline, { id, text: "No sales here" }, can);
  assert.deepEqual(await states(deniz), [
    ["can", "declined", "No sales here"],
    ["ece", "answered", "80 orders"],
    ["mert", "answered", "120 orders"],
  ]);
  const asBot = {
    context: { ...server(), session: null, bot: { profile: ada, person: author.user } },
  };
  assert.deepEqual(await states(asBot), [
    ["can", "declined", null],
    ["ece", "answered", null],
    ["mert", "answered", null],
  ]);

  await call(colleagues.takeBack, { id }, mert);
  assert.deepEqual((await states(deniz))?.[2], ["mert", "accepted", null]);
  // The author reads it no longer, and its writer still has the words.
  const { requests } = await call(colleagues.received, undefined, mert);
  assert.equal(requests[0]?.text, "120 orders");
});

test("nobody else reads, answers or withdraws a request, and a withdrawn one is gone", async () => {
  const { colleagues } = appRouter;
  const deniz = as(await testPerson(store.db, "deniz"));
  const mert = as(await testPerson(store.db, "mert"));
  const ece = as(await testPerson(store.db, "ece"));
  await assert.rejects(call(colleagues.ask, request(["nobody"]), deniz), refusedAs("BAD_REQUEST"));
  await assert.rejects(
    call(colleagues.ask, request(["mert"], Date.now()), deniz),
    refusedAs("BAD_REQUEST"),
  );
  const { id } = await call(colleagues.ask, request(["mert"]), deniz);
  assert.deepEqual((await call(colleagues.received, undefined, ece)).requests, []);
  await assert.rejects(call(colleagues.share, { id, text: "Mine" }, ece), refusedAs("NOT_FOUND"));
  await assert.rejects(call(colleagues.withdraw, { id }, mert), refusedAs("NOT_FOUND"));

  await call(colleagues.withdraw, { id }, deniz);
  assert.deepEqual((await call(colleagues.received, undefined, mert)).requests, []);
  await assert.rejects(call(colleagues.share, { id, text: "Late" }, mert), refusedAs("NOT_FOUND"));
  await call(colleagues.withdraw, { id, withdrawn: false }, deniz);
  assert.equal((await call(colleagues.received, undefined, mert)).requests[0]?.id, id);
});

test("whoever has not answered hears a day before, and the author once at the end", async () => {
  await testPerson(store.db, "deniz");
  await testPerson(store.db, "mert");
  await testPerson(store.db, "ece");
  let now = Date.UTC(2026, 11, 2, 7, 0);
  const desk = new ColleagueDesk(store.db, () => now);
  const { id } = await desk.ask(
    { id: "deniz", name: "deniz" },
    request(["mert", "ece"], now + 72 * HOUR),
    null,
  );
  await desk.share("ece", id, "80 orders");
  const told: string[] = [];
  desk.subscribe((userId) => told.push(userId));
  now += 48 * HOUR;
  await desk.start();
  await desk.start();
  assert.deepEqual(told, ["mert"]);
  now += 24 * HOUR;
  await desk.start();
  await desk.start();
  desk.stop();
  assert.deepEqual(told, ["mert", "deniz"]);
});
