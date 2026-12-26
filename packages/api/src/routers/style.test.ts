import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";
import { test, type TestContext } from "node:test";

import { learnedWriting, sentMailLearning } from "@novogent/db/schema/sent-mail";
import { appAskUsage } from "@novogent/db/schema/apps";
import { hostedAccount } from "@novogent/db/schema/waiting";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";

import { testPerson } from "../access/access.fixtures";
import { activeBinding } from "../company/bindings";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { BotCaller } from "../context";
import { appRouter } from "./index";

const ACCOUNT = "conn-1";
const scope = { kind: "search" as const, words: "invoice" };

/** A company whose Bot reaches one mailbox, which `owner` signed in to. */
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
  const { installationId } = await activeBinding(store.db, ada);
  await store.db.insert(hostedAccount).values({
    installationId,
    id: ACCOUNT,
    app: "gmail",
    state: "ok",
    since: new Date(),
    signedInBy: "deniz",
  });
  const account = {
    connection_id: ACCOUNT,
    connector: "gmail",
    status: "active",
    label: "deniz@example.test",
    created_at: "2026-12-01T00:00:00Z",
  };
  Object.assign(hub.bot("ada"), {
    call: async (method: string, _params: unknown, schema: { parse(value: unknown): unknown }) =>
      schema.parse(method === "connectors.catalog" ? { connectors: [] } : { accounts: [account] }),
  });
  const asked: { path: string; body: Record<string, unknown> }[] = [];
  let reading: unknown = { state: "reading" };
  let whileItBegins = async () => {};
  hub.api.request = async (_method, path, input) => {
    if (path === "/api/profiles")
      return input.schema.parse({
        profiles: [{ name: "default", is_default: true, path: "/unused" }],
      });
    const name = path.split("/").at(-1) ?? "";
    if (name === "learn") await whileItBegins();
    asked.push({ path: name, body: { ...(input.body as object) } });
    return input.schema.parse(
      name === "learn" ? { job: "j" } : name === "result" ? reading : { stopped: true },
    );
  };
  const shared = { db: store.db, trustedOrigins: [], hermes: async () => hub };
  return {
    db: store.db,
    ada,
    deniz,
    mert,
    asked,
    answers: (value: unknown) => (reading = value),
    meanwhile: (run: () => Promise<void>) => (whileItBegins = run),
    as: (session: typeof deniz) => ({ context: { session, ...shared } }),
    bot: (caller: Omit<BotCaller, "profile">) => ({
      context: { session: null, bot: { profile: ada, ...caller }, ...shared },
    }),
  };
}

const used = {
  service: "openrouter",
  model: "m",
  usage: {
    input_tokens: 100,
    output_tokens: 10,
    cache_read_tokens: 0,
    reasoning_tokens: 0,
    cost_usd: 0.02,
  },
};
const learned = {
  state: "done",
  threads: ["t1", "t2"],
  more: true,
  used,
  items: [
    { kind: "tone", question: null, text: "Greets with Hello.", times: 1 },
    { kind: "answer", question: "Do you ship to Spain?", text: "Yes, in five days.", times: 2 },
    { kind: "rule", question: null, text: "Refunds within 14 days.", times: 2 },
  ],
};

/** Waits for the follower to store what the reading brought. */
async function settled(read: () => Promise<{ learning: { state: string } | null }>) {
  for (let tries = 0; tries < 100; tries += 1) {
    if ((await read()).learning?.state !== "reading") return;
    await pause(20);
  }
  assert.fail("the reading did not end");
}

test("a reading waits for its person's review, and Bots follow only what they kept", async (t) => {
  const { db, ada, as, bot, deniz, asked, answers } = await company(t);
  const { style } = appRouter;
  answers(learned);
  const wish = { botId: ada, accountId: ACCOUNT, scope };
  assert.deepEqual(await call(style.learn, wish, as(deniz)), { refused: null });
  await settled(() => call(style.page, undefined, as(deniz)));
  const sent = asked.find(({ path }) => path === "learn")?.body;
  assert.deepEqual([sent?.most, sent?.search, sent?.label], [30, "invoice", null]);

  const run = bot({ person: null, work: { userId: "deniz" } });
  assert.deepEqual((await call(style.get, {}, run)).answers, []);
  const { learned: shown } = await call(style.page, undefined, as(deniz));
  // What a reading brought after the page was read waits for its own look.
  await db
    .insert(learnedWriting)
    .values({ id: "later", userId: "deniz", kind: "tone", text: "Not seen yet." });
  await call(style.keepAll, { ids: shown.map(({ id }) => id) }, as(deniz));
  const follows = await call(style.get, { about: "shipping to Spain" }, run);
  assert.equal(follows.lines, "Greets with Hello.");
  assert.deepEqual(follows.answers, [
    { question: "Do you ship to Spain?", answer: "Yes, in five days." },
  ]);
  // A rule is the person's decision, so keeping the rest does not keep it.
  assert.deepEqual(follows.rules, []);
  assert.equal((await db.select().from(appAskUsage))[0]?.cost, 0.02);

  await call(style.learnMore, undefined, as(deniz));
  assert.deepEqual(asked.findLast(({ path }) => path === "learn")?.body.seen, ["t1", "t2"]);
});

test("nobody reads a mailbox somebody else signed in to, and no Bot starts a reading", async (t) => {
  const { ada, as, bot, deniz, mert, asked } = await company(t);
  const { style } = appRouter;
  const wish = { botId: ada, accountId: ACCOUNT, scope };
  assert.deepEqual(await call(style.learn, wish, as(mert)), { refused: "mailbox" });
  await assert.rejects(call(style.labels, wish, as(mert)), { code: "NOT_FOUND" });
  await assert.rejects(call(style.learn, wish, bot({ person: deniz.user })));
  const { mailboxes } = await call(style.mailboxes, undefined, as(mert));
  assert.deepEqual(
    mailboxes.map(({ stands, label }) => [stands, label]),
    [["notOwn", ""]],
  );
  assert.deepEqual(asked, []);
});

test("forgetting leaves the person's own words and nothing that came from their mail", async (t) => {
  const { db, ada, as, bot, deniz, asked } = await company(t);
  const { style } = appRouter;
  await call(style.save, { lines: "Short and friendly." }, as(deniz));
  await call(style.learn, { botId: ada, accountId: ACCOUNT, scope }, as(deniz));
  const run = bot({ person: null, work: { userId: "deniz" } });
  await call(style.addLine, { line: "Signs with the first name." }, run);

  await call(style.forget, undefined, as(deniz));
  assert.deepEqual(await db.select().from(learnedWriting), []);
  const [row] = await db.select().from(sentMailLearning);
  assert.deepEqual(
    [row?.state, row?.threads, row?.mailbox, row?.scope, row?.allowedAt],
    ["declined", [], null, null, null],
  );
  assert.ok(asked.some(({ path }) => path === "stop"));
  assert.equal((await call(style.get, {}, run)).lines, "Short and friendly.");
  await assert.rejects(call(style.addLine, { line: "Short." }, run), { code: "CONFLICT" });
});

test("a reading forgotten while it began is stopped", async (t) => {
  const { db, ada, as, deniz, asked, meanwhile } = await company(t);
  const { style } = appRouter;
  meanwhile(async () => void (await call(style.forget, undefined, as(deniz))));
  await call(style.learn, { botId: ada, accountId: ACCOUNT, scope }, as(deniz));
  for (let tries = 0; tries < 100 && asked.at(-1)?.path !== "stop"; tries += 1) await pause(20);
  assert.equal(asked.at(-1)?.path, "stop");
  assert.equal((await db.select().from(sentMailLearning))[0]?.state, "declined");
});

test("a Bot is told once to ask the mailbox's person, and not now ends it", async (t) => {
  const { as, bot, deniz, mert } = await company(t);
  const { style } = appRouter;
  assert.equal((await call(style.get, {}, bot({ person: mert.user }))).offer, undefined);
  assert.ok((await call(style.get, {}, bot({ person: deniz.user }))).offer);
  assert.equal((await call(style.get, {}, bot({ person: deniz.user }))).offer, undefined);
  await call(style.decline, undefined, bot({ person: deniz.user }));
  assert.equal((await call(style.page, undefined, as(deniz))).learning?.state, "declined");
});
