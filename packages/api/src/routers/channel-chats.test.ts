import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, beforeEach, test } from "node:test";

import type { Session } from "@novogent/auth";
import { channelReader } from "@novogent/db/schema/access";
import { messagingAccount } from "@novogent/db/schema/messaging";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { testPerson } from "../access/access.fixtures";
import { runAction } from "../bot-calls";
import { toChannelMessage } from "../company/channel-chat-actions";
import { openness } from "../company/channel-chats";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { appRouter } from "./index";

// A stand-in `hermes` answers the plugin's routes with two stored Telegram conversations: one with
// a person who has an account here and one with a stranger. The plugin itself is tested in
// hermes-plugin/tests/test_channel_routes.py.

const FAKE_HERMES = `#!/usr/bin/env node
import { createServer } from "node:http";
const chats = JSON.parse(process.env.HERMES_FAKE_CHATS);
const server = createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => (body += chunk));
  request.on("end", () => {
    const { session } = body ? JSON.parse(body) : {};
    const answers = {
      "/api/plugins/novogent/channels/chats": { chats, next: null },
      "/api/plugins/novogent/channels/chat": { chat: chats.find((chat) => chat.id === session) ?? null },
      "/api/plugins/novogent/channels/words": {
        found: chats.map((chat) => ({ chat, role: "user", snippet: ">>>secret<<< of " + chat.id, at: 10 })),
      },
    };
    const answer = answers[new URL(request.url, "http://hermes").pathname];
    response.writeHead(answer ? 200 : 404, { "content-type": "application/json" });
    response.end(JSON.stringify(answer ?? { detail: "Not Found" }));
  });
});
server.listen(0, "127.0.0.1", () => console.log("HERMES_BACKEND_READY port=" + server.address().port));
process.on("SIGTERM", () => process.exit(0));
`;

const stored = (id: string, account: string) => ({
  id,
  platform: "telegram",
  chat_type: "dm",
  chat_id: account,
  accounts: [account],
  sure: true,
  number: null,
  user_name: `Name of ${id}`,
  chat_name: null,
  scope: null,
  last_active: 20,
  recent: [{ role: "user", text: `secret of ${id}`, at: 20, kind: null }],
});

const dir = mkdtempSync(join(tmpdir(), "novogent-channel-chats-"));
const bin = join(dir, "hermes.mjs");
writeFileSync(bin, FAKE_HERMES);
chmodSync(bin, 0o755);
after(() => rmSync(dir, { recursive: true, force: true }));

let store: TestDatabase;
let hub: HermesHub;
let bora: string;
beforeEach(async () => {
  store = createTestDatabase();
  process.env.HERMES_FAKE_CHATS = JSON.stringify([
    stored("linked", "111"),
    stored("stranger", "222"),
  ]);
  hub = new HermesHub({ install: { bin, agentDir: dir } });
  await bindTestProfiles(store.db, hub, ["default", "bora"]);
  bora = botIdOf(hub, "bora");
});
afterEach(() => {
  hub.close();
  store.close();
});

const as = (session: Session): { context: Context } => ({
  context: { session, db: store.db, hermes: () => Promise.resolve(hub), trustedOrigins: [] },
});
const refusedWith = (code: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === code;

test("an owner reads a stranger's conversation and learns only that a colleague's exists", async () => {
  const owner = await testPerson(store.db, "owner", { owner: true });
  const colleague = await testPerson(store.db, "colleague", { on: [bora] });
  const reader = await testPerson(store.db, "reader", { on: [bora] });
  const member = await testPerson(store.db, "member", { on: [bora] });
  await store.db.insert(channelReader).values({ botId: bora, userId: "reader" });
  await store.db
    .insert(messagingAccount)
    .values({ botId: bora, platform: "telegram", accountId: "111", userId: "colleague" });
  const { list, read, search } = appRouter.channelChats;

  for (const who of [owner, reader]) {
    const seen = await call(list, { botId: bora }, as(who));
    assert.deepEqual(
      seen.chats.map(({ id, name, last }) => [id, name, last?.text]),
      [["stranger", "Name of stranger", "secret of stranger"]],
    );
    assert.deepEqual(seen.closed, ["telegram"]);
    const { found } = await call(search, { botId: bora, query: "secret" }, as(who));
    assert.deepEqual(
      found.map(({ chat }) => chat.id),
      ["stranger"],
    );
    assert.doesNotMatch(JSON.stringify([seen, found]), /linked|111/);
    await assert.rejects(
      call(read, { botId: bora, chat: "linked" }, as(who)),
      refusedWith("FORBIDDEN"),
    );
    await assert.rejects(call(read, { botId: bora, chat: "gone" }, as(who)), refusedWith("GONE"));
  }

  const own = await call(list, { botId: bora }, as(colleague));
  assert.deepEqual(
    own.chats.map(({ id, mine }) => [id, mine]),
    [["linked", true]],
  );
  assert.deepEqual(own.closed, []);

  assert.deepEqual(await call(list, { botId: bora }, as(member)), {
    chats: [],
    closed: [],
    next: null,
  });
  assert.deepEqual(await call(search, { botId: bora, query: "secret" }, as(member)), { found: [] });
  for (const chat of ["linked", "stranger"])
    await assert.rejects(call(read, { botId: bora, chat }, as(member)), refusedWith("FORBIDDEN"));

  await assert.rejects(
    runAction(
      as(owner).context,
      { profile: bora, person: owner.user },
      { action: "channelChats.list", input: { botId: bora } },
    ),
    /own device/,
  );
});

test("a conversation the app does not name for sure stays closed once somebody is linked there", () => {
  const chat = { platform: "whatsapp", group: false, pair: true, accounts: ["155"], sure: false };
  const linked = new Map([["whatsapp", new Map([["4479", new Set(["colleague"])]])]]);
  const reader = { id: "owner", reads: true };
  assert.equal(openness(chat, linked, reader), "closed");
  assert.equal(openness(chat, new Map(), reader), "open");
  assert.equal(openness({ ...chat, sure: true }, linked, reader), "open");
  // An account that changed hands holds the words of both.
  const both = new Map([["whatsapp", new Map([["155", new Set(["owner", "colleague"])]])]]);
  assert.equal(openness({ ...chat, sure: true }, both, reader), "closed");
});

test("only what the app showed is read, without what a person wrote from here", () => {
  const item = {
    kind: "message" as const,
    id: "1",
    rowId: 1,
    role: "user" as const,
    text: "hello",
    at: 10,
  };
  assert.deepEqual(toChannelMessage(item, false), {
    id: "1",
    from: "them",
    name: null,
    text: "hello",
    at: 10_000,
    files: [],
  });
  assert.equal(toChannelMessage({ ...item, author: { id: "p1", name: "Ada" } }, false), null);
});
