import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { MEMORY_NAMES } from "@novogent/db/binding-schema";
import { user } from "@novogent/db/schema/auth";
import { memoryReceipt } from "@novogent/db/schema/memory";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub, NoSuchBot, routines, type HermesApiRequest } from "@novogent/hermes";
import { HERMES_MIN_VERSION } from "@novogent/hermes/install";
import { peerOf, sessionOf } from "@novogent/memory";

import { ToolRefusal } from "../company/desk";
import { botIdOf, profileName } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { CompanyHermes } from "../company/installations";
import { memoryOp, runMemoryOp, runMemoryTool } from "./channel";
import { carryMemoryNames } from "./names";
import { readMemoryRow } from "./runtime";
import {
  connectLocalMemory,
  connectMemory,
  disconnectMemory,
  joinMemory,
  MEMORY_BOT,
  MemoryKeyRefused,
} from "./setup";

function space(workspace: string) {
  const claims = Buffer.from(JSON.stringify({ t: "", w: workspace })).toString("base64url");
  return { workspace, key: `e30.${claims}.sig` };
}

test("a transferred company's memory names wait while memory is off and are carried once it is on", async (t) => {
  const { context, home, input, create, keeper } = await fixture(t);
  const { db } = context;
  await db.insert(memoryReceipt).values({ digest: MEMORY_NAMES, applied: false });
  await disconnectMemory(context);
  assert.equal(await carryMemoryNames(context), false);
  await connectMemory(context, "u1", input, create);
  assert.equal(await carryMemoryNames(context), true);
  assert.deepEqual(await db.select().from(memoryReceipt), [
    { digest: MEMORY_NAMES, applied: true },
  ]);
  const file = JSON.parse(await readFile(join(home, "novogent", "memory.json"), "utf8"));
  assert.deepEqual(file, { memory_bot: keeper });
});

async function fixture(t: TestContext, interrupt = false) {
  const store = createTestDatabase();
  const home = await mkdtemp(join(tmpdir(), "novogent-memory-"));
  const hub = new HermesHub({
    install: { home, agentDir: home, bin: join(home, "unused"), version: HERMES_MIN_VERSION },
  });
  t.after(async () => {
    await hub.close();
    store.close();
    await rm(home, { recursive: true, force: true });
  });
  await mkdir(join(home, "plugins", "novogent", "memory"), { recursive: true });
  const { db } = store;
  const names = ["default", "ada", MEMORY_BOT];
  await bindTestProfiles(db, hub, names);
  await db.insert(user).values({ id: "u1", name: "Deniz", email: "deniz@example.test" });
  const configured: string[] = [];
  const reviews: routines.CronJob[] = [];
  const time = Math.floor(Date.now() / 1000);
  hub.api.request = async <T>(method: string, path: string, request: HermesApiRequest<T>) => {
    if (path === "/api/cron/jobs" && method === "GET") return request.schema.parse(reviews);
    if (path === "/api/cron/jobs" && method === "POST") {
      assert.ok(request.body && typeof request.body === "object");
      const job = routines.cronJobSchema.parse({
        ...request.body,
        id: "review",
        profile: request.profile,
        enabled: true,
        schedule: undefined,
      });
      reviews.push(job);
      return request.schema.parse(job);
    }
    if (path === "/api/cron/jobs/review/pause" || path === "/api/cron/jobs/review/resume") {
      const job = reviews.find(({ profile }) => profile === request.profile);
      assert.ok(job);
      job.enabled = path.endsWith("/resume");
      return request.schema.parse(job);
    }
    if (path === "/api/config" && request.profile) {
      configured.push(request.profile);
      if (request.profile === "ada") throw new Error("Cannot change Ada's provider");
      return request.schema.parse({ ok: true });
    }
    if (path === "/api/sessions" && request.profile && names.includes(request.profile))
      return request.schema.parse({ sessions: [{ id: "s1", last_active: time }] });
    throw new Error("Unexpected Hermes call");
  };
  const messages: { path: string; body: unknown }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/messages") && typeof options.body === "string")
      messages.push({ path, body: JSON.parse(options.body) });
    return Response.json({ items: [], page: 1, pages: 1, total: 0 });
  });
  const context = { db, hermes: async () => hub };
  const input = { url: "http://honcho.test", company: space("shared"), private: space("private") };
  const create: Parameters<typeof connectMemory>[3] = async (name, progress) => {
    if (progress.resumeId) {
      assert.equal(botIdOf(hub, name), progress.resumeId);
      return progress.resumeId;
    }
    const current = (await hub.discover()).profiles.map(({ profile }) => profile.name);
    assert.ok(!current.includes(name));
    await bindTestProfiles(db, hub, [...current, name]);
    const id = botIdOf(hub, name);
    await progress.created(id);
    if (interrupt) throw new Error("Interrupted after binding");
    return id;
  };
  if (interrupt) {
    await assert.rejects(connectMemory(context, "u1", input, create), /Interrupted after binding/);
    const pending = await readMemoryRow(db);
    assert.ok(pending?.keeperProfile && pending.memoryBot);
    assert.equal(pending.enabled, false);
    assert.equal(pending.memoryBot, botIdOf(hub, pending.keeperProfile));
    assert.equal(configured.length, 0);
    assert.equal(reviews.length, 0);
  }
  const result = await connectMemory(context, "u1", input, create);
  const keeper = (await readMemoryRow(db))?.memoryBot;
  assert.ok(keeper);
  return {
    context,
    hub,
    names,
    home,
    configured,
    reviews,
    messages,
    result,
    keeper,
    input,
    create,
    time,
  };
}

/** A turn no person is known for. */
const nobody = (profile: string) => ({ caller: async () => ({ profile, person: null }) });

test("the saved keeper is a company Bot, even when another profile took its name", async (t) => {
  const { context, hub, names, home, configured, reviews, result, keeper, input, create } =
    await fixture(t);
  const name = profileName(hub, keeper);
  assert.notEqual(name, MEMORY_BOT);
  assert.deepEqual(result.failed, [botIdOf(hub, "ada")]);
  assert.deepEqual(configured.sort(), [...names, name].sort());
  assert.deepEqual(JSON.parse(await readFile(join(home, "novogent", "memory.json"), "utf8")), {
    memory_bot: keeper,
  });
  assert.partialDeepStrictEqual(reviews, [{ deliver: `bot-chat:${name}` }]);
  await joinMemory(context, botIdOf(hub, "default"));
  assert.equal(configured.at(-1), "default");
  await assert.rejects(joinMemory(context, "default"), NoSuchBot);
  await connectMemory(context, "u1", input, async () => assert.fail("keeper already exists"));
  assert.equal((await readMemoryRow(context.db))?.memoryBot, keeper);
  assert.equal(reviews.length, 1);

  await bindTestProfiles(context.db, hub, names);
  await bindTestProfiles(context.db, hub, [...names, name]);
  const replacement = botIdOf(hub, name);
  assert.notEqual(replacement, keeper);
  await assert.rejects(
    runMemoryTool(
      context,
      replacement,
      { name: "memory_sessions", args: {} },
      { id: null },
      nobody(replacement),
    ),
    ToolRefusal,
  );
  await connectMemory(context, "u1", input, create);
  const current = (await readMemoryRow(context.db))?.memoryBot;
  assert.ok(current && current !== replacement && current !== keeper);
  assert.equal(botIdOf(hub, name), replacement);
  assert.deepEqual((await disconnectMemory(context)).failed, [botIdOf(hub, "ada")]);
});

test("memory turns on with the keys this installation's Honcho signed, and not with another's", async (t) => {
  const store = createTestDatabase();
  t.after(() => store.close());
  await store.db.insert(user).values({ id: "u1", name: "Deniz", email: "deniz@example.test" });
  let signer = "another program's secret";
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const { pathname, searchParams } = new URL(url);
    calls.push(pathname);
    const workspace = searchParams.get("workspace_id");
    if (pathname !== "/v3/keys" || !workspace)
      return Response.json({ id: "w", items: [], page: 1, pages: 1, total: 0 });
    const signed = `e30.${Buffer.from(JSON.stringify({ t: "", w: workspace })).toString("base64url")}`;
    return Response.json({
      key: `${signed}.${createHmac("sha256", signer).update(signed).digest("base64url")}`,
    });
  });
  // Past the keys, the first thing connecting asks for is the company's Hermes.
  const context = {
    db: store.db,
    hermes: async () => {
      throw new Error("The keys were taken");
    },
  };
  const connect = () =>
    connectLocalMemory(
      context,
      "u1",
      { url: "http://127.0.0.1:5836", adminKey: "admin", secret: "our secret" },
      async () => assert.fail("No keeper is made here"),
    );
  await assert.rejects(connect(), MemoryKeyRefused);
  assert.equal(await readMemoryRow(store.db), null);
  signer = "our secret";
  await assert.rejects(connect(), /The keys were taken/);
  assert.ok(calls.includes("/v3/keys"));
});

test("resuming setup keeps one verified keeper and one primary review across homes", async (t) => {
  const { context: local, hub, keeper, input, create, reviews, home } = await fixture(t, true);
  assert.equal((await readMemoryRow(local.db))?.keeperProfile, null);
  assert.equal((await hub.discover()).profiles.length, 4);
  const company = new CompanyHermes(local.db, async () => hub);
  const context = { db: local.db, hermes: company.resolve, installations: company };
  const companion = join(home, "companion");
  await mkdir(join(companion, "plugins", "novogent", "memory"), { recursive: true });
  const names = ["default", "ada", profileName(hub, keeper)];
  const commands: { name: string; body: unknown }[] = [];
  const makeCompanion = () => {
    const peer = new HermesHub({
      install: {
        home: companion,
        agentDir: companion,
        bin: join(companion, "unused"),
        version: HERMES_MIN_VERSION,
      },
    });
    peer.discover = async () => ({
      identity: "b".repeat(32),
      profiles: names.map((name) => ({
        profile: { name, is_default: name === "default" },
        previousNames: [],
        proof: name,
      })),
    });
    peer.api.request = async (_method, path, request) => {
      assert.equal(path, "/api/config");
      assert.ok(request.profile);
      commands.push({ name: request.profile, body: request.body });
      return request.schema.parse({ ok: true });
    };
    return peer;
  };
  try {
    const peer = makeCompanion();
    const installation = await company.attach(async () => peer);
    const refused = botIdOf(hub, "ada");
    const others = names.map((name) => botIdOf(peer, name));
    const connect = () => connectMemory(context, "u1", input, create);
    const changes = await Promise.all([connect(), connect()]);
    for (const change of changes) assert.deepEqual(change.failed, [refused]);
    assert.equal((await readMemoryRow(local.db))?.memoryBot, keeper);
    assert.equal(reviews.length, 1);
    assert.equal(reviews[0]?.profile, profileName(hub, keeper));
    assert.deepEqual(commands.map(({ name }) => name).sort(), [...names, ...names].sort());
    for (const { body } of commands)
      assert.deepEqual(body, { config: { memory: { provider: "novogent-memory" } } });
    commands.length = 0;
    await company.disconnect(installation);
    assert.deepEqual((await disconnectMemory(context)).failed, [refused, ...others].sort());
    assert.equal(reviews[0]?.enabled, false);
    assert.equal(commands.length, 0);
    await company.attach(async () => makeCompanion(), installation);
    assert.deepEqual((await disconnectMemory(context)).failed, [refused]);
    assert.deepEqual(commands.map(({ name }) => name).sort(), [...names].sort());
    for (const { body } of commands)
      assert.deepEqual(body, { config: { memory: { provider: "" } } });
    assert.equal((await readMemoryRow(local.db))?.enabled, false);
    assert.deepEqual((await connect()).failed, [refused]);
    assert.equal(reviews.length, 1);
    assert.equal(reviews[0]?.enabled, true);
  } finally {
    await company.close();
  }
});

test("session sync and review separate equal local IDs and map the teammate author", async (t) => {
  const { context, hub, keeper, messages, names, time } = await fixture(t);
  const ada = botIdOf(hub, "ada");
  const sender = botIdOf(hub, "default");
  const call = memoryOp.parse({
    op: "turn",
    args: {
      event_id: randomUUID(),
      user: "Question",
      assistant: "Answer",
      author: { id: "bot:default", is_bot: true },
    },
  });
  await runMemoryOp(context, ada, call, "s1", nobody(ada));
  await runMemoryOp(context, ada, call, "s1", nobody(ada));
  assert.equal(messages.length, 1);
  assert.ok(messages[0]?.path.endsWith(`/sessions/${sessionOf(`${ada}:s1`)}/messages`));
  assert.deepEqual(messages[0]?.body, {
    messages: [
      { peer_id: peerOf({ kind: "bot", profile: sender }), content: "Question" },
      { peer_id: peerOf({ kind: "bot", profile: ada }), content: "Answer" },
    ],
  });
  const impostor = memoryOp.parse({
    op: "turn",
    args: {
      event_id: randomUUID(),
      user: "Question",
      assistant: "Answer",
      author: { id: `bot:${sender}`, is_bot: true },
    },
  });
  await runMemoryOp(context, ada, impostor, "s1", nobody(ada));
  assert.match(JSON.stringify(messages[1]?.body), /"peer_id":"guest-[0-9a-f]{8}"/);
  const list = (turn: Parameters<typeof runMemoryTool>[4]) =>
    runMemoryTool(context, keeper, { name: "memory_sessions", args: {} }, { id: null }, turn);
  await assert.rejects(list(nobody(keeper)), ToolRefusal);
  const review = await list({ ...nobody(keeper), run: { kind: "routine", id: "review" } });
  assert.deepEqual(
    review.sessions,
    names.map((name) => {
      const bot = botIdOf(hub, name);
      return {
        session: sessionOf(`${bot}:s1`),
        bot,
        title: null,
        last_active: new Date(time * 1000).toISOString(),
        messages: 0,
        teams: [],
      };
    }),
  );
  for (const memory of ["bot:ada", `bot:b~${"0".repeat(32)}`, `team:bot:b~${"0".repeat(32)}`]) {
    await assert.rejects(
      runMemoryTool(
        context,
        keeper,
        { name: "memory_save", args: { memory, fact: "Forbidden", guessed: false } },
        { id: null },
        nobody(keeper),
      ),
      ToolRefusal,
    );
  }
});
