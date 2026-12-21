import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub, NoSuchBot, type HermesApiRequest } from "@novogent/hermes";
import { peerOf, sessionOf } from "@novogent/memory";

import { ToolRefusal } from "../company/desk";
import { botIdOf, profileName } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { memoryOp, runMemoryOp, runMemoryTool } from "./channel";
import { readMemoryRow } from "./runtime";
import { connectMemory, disconnectMemory, joinMemory, MEMORY_BOT } from "./setup";

function space(workspace: string) {
  const claims = Buffer.from(JSON.stringify({ t: "", w: workspace })).toString("base64url");
  return { workspace, key: `e30.${claims}.sig` };
}

async function fixture(t: TestContext) {
  const store = createTestDatabase();
  const home = await mkdtemp(join(tmpdir(), "novogent-memory-"));
  const hub = new HermesHub({ install: { home, agentDir: home, bin: join(home, "unused") } });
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
  const reviews: unknown[] = [];
  const time = Math.floor(Date.now() / 1000);
  hub.api.request = async <T>(method: string, path: string, request: HermesApiRequest<T>) => {
    if (path === "/api/cron/jobs" && method === "GET") return request.schema.parse([]);
    if (path === "/api/cron/jobs" && method === "POST") {
      reviews.push(request.body);
      return request.schema.parse({ id: "review", profile: request.profile });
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
  const create = async (name: string) => {
    const current = (await hub.discover()).profiles.map(({ profile }) => profile.name);
    assert.ok(!current.includes(name));
    await bindTestProfiles(db, hub, [...current, name]);
    return botIdOf(hub, name);
  };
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

test("the saved keeper is a company Bot, even when another profile took its name", async (t) => {
  const { context, hub, names, home, configured, reviews, result, keeper, input, create } =
    await fixture(t);
  const name = profileName(hub, keeper);
  assert.notEqual(name, MEMORY_BOT);
  assert.deepEqual(result.failed, [botIdOf(hub, "ada")]);
  assert.deepEqual(configured.sort(), [...names, name].sort());
  assert.deepEqual(JSON.parse(await readFile(join(home, "novogent", "memory.json"), "utf8")), {
    memory_bot: name,
  });
  assert.partialDeepStrictEqual(reviews, [{ deliver: `bot-chat:${name}` }]);
  await joinMemory(context.db, hub, botIdOf(hub, "default"));
  assert.equal(configured.at(-1), "default");
  await assert.rejects(joinMemory(context.db, hub, "default"), NoSuchBot);
  await connectMemory(context, "u1", input, async () => assert.fail("keeper already exists"));
  assert.equal((await readMemoryRow(context.db))?.memoryBot, keeper);

  await bindTestProfiles(context.db, hub, names);
  await bindTestProfiles(context.db, hub, [...names, name]);
  const replacement = botIdOf(hub, name);
  assert.notEqual(replacement, keeper);
  await assert.rejects(
    runMemoryTool(context, replacement, { name: "memory_sessions", args: {} }, { id: null }),
    ToolRefusal,
  );
  await connectMemory(context, "u1", input, create);
  const current = (await readMemoryRow(context.db))?.memoryBot;
  assert.ok(current && current !== replacement && current !== keeper);
  assert.equal(botIdOf(hub, name), replacement);
  assert.deepEqual((await disconnectMemory(context)).failed, [botIdOf(hub, "ada")]);
});

test("session sync and review separate equal local IDs and map the teammate author", async (t) => {
  const { context, hub, keeper, messages, names, time } = await fixture(t);
  const ada = botIdOf(hub, "ada");
  const sender = botIdOf(hub, "default");
  const call = memoryOp.parse({
    op: "turn",
    args: { user: "Question", assistant: "Answer", author: { id: "bot:default", is_bot: true } },
  });
  await runMemoryOp(context, ada, call, "s1");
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
    args: { user: "Question", assistant: "Answer", author: { id: `bot:${sender}`, is_bot: true } },
  });
  await runMemoryOp(context, ada, impostor, "s1");
  assert.match(JSON.stringify(messages[1]?.body), /"peer_id":"guest-[0-9a-f]{8}"/);
  const review = await runMemoryTool(
    context,
    keeper,
    { name: "memory_sessions", args: {} },
    { id: null },
  );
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
        { name: "memory_save", args: { memory, fact: "Forbidden" } },
        { id: null },
      ),
      ToolRefusal,
    );
  }
});
