import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";

import { BOT_ACTION_DAYS } from "../schemas/actions";
import { listActions, listObstacles, markFailedSteps } from "./actions";
import { handlePluginCall, type ToolChannel } from "./channel";

let store: TestDatabase;
beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

const boraId = "b~11111111111111111111111111111111";
const channel: ToolChannel = {
  token: "the-token",
  holding: () => true,
  identify: async (name) => (name === "bora" ? boraId : "b~22222222222222222222222222222222"),
  check: async () => {},
  close: async () => {},
};

/** A batch as the plugin's hook sends it, from this machine with the channel's token by default. */
function send(body: unknown, token = channel.token) {
  return handlePluginCall(
    new Request("http://127.0.0.1:5731/plugin/actions/record", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }),
    { kind: "actions" },
    {
      remote: "127.0.0.1",
      channel,
      services: {
        server: {
          db: store.db,
          hermes: () => assert.fail("Unexpected Hermes call"),
          trustedOrigins: [],
        },
        markdown: () => assert.fail("Unexpected reply"),
        viewNamed: () => assert.fail("Unexpected view"),
      },
    },
  );
}

const anyone = async (sessions: ReadonlySet<string>) => sessions;
const noLook = async () => () => false;

const action = (tool: string, at: number, outcome = "ok") => ({
  tool,
  outcome,
  summary: `${tool} summary`,
  duration_ms: 12,
  at,
});

test("a Bot's tool calls from the plugin read back newest first, a page at a time, within the kept days", async () => {
  const now = Date.now();
  const old = now - (BOT_ACTION_DAYS + 1) * 24 * 60 * 60 * 1000;
  const sent = await send({
    profile: "bora",
    args: {
      actions: [
        action("web_search", now - 3000),
        action("terminal", now - 2000, "error"),
        action("send_message", now - 1000, "blocked"),
        action("read_file", old),
      ],
    },
  });
  assert.equal(sent.status, 200);
  await send({ profile: "ada", args: { actions: [action("todo", now)] } });

  const first = await listActions(store.db, { botId: boraId, limit: 2 }, anyone, noLook);
  assert.deepEqual(
    first.actions.map((each) => [each.tool, each.outcome]),
    [
      ["send_message", "blocked"],
      ["terminal", "error"],
    ],
  );
  assert.ok(first.next);
  const second = await listActions(
    store.db,
    { botId: boraId, limit: 2, cursor: first.next },
    anyone,
    noLook,
  );
  assert.deepEqual(
    second.actions.map((each) => each.tool),
    ["web_search"],
    "an action older than the kept days is not shown",
  );
  assert.equal(second.next, null);
});

test("a stored step whose call failed says so, by the call's id on its own Bot", async () => {
  const at = Date.now();
  const actions = [
    { ...action("run_novogent_action", at, "error"), call: "c1" },
    { ...action("run_novogent_action", at), call: "c2" },
    { ...action("terminal", at, "blocked"), call: "c3" },
  ];
  await send({ profile: "bora", args: { actions } });
  const items = ["c1", "c2", "c3", "c4"].map(
    (id) => ({ kind: "step", id, tool: "run_novogent_action", at: 1, ok: true }) as const,
  );
  const okOf = async (botId: string) =>
    (await markFailedSteps(store.db, botId, items)).map((item) => item.kind === "step" && item.ok);
  assert.deepEqual(await okOf(boraId), [false, true, false, true]);
  assert.deepEqual(await okOf("b~22222222222222222222222222222222"), [true, true, true, true]);
});

test("what stopped a Bot is counted by its reason, and a private conversation's reason stays out", async () => {
  const at = Date.now() - 1000;
  const refused = (session: string, unattended: boolean) => ({
    ...action("run_novogent_action", at, "error"),
    summary: "action: company.setPolicy; input: {}",
    reason: "Only an owner changes this.",
    session,
    unattended,
  });
  const actions = [
    refused("routine-1", true),
    refused("routine-2", true),
    refused("private-chat", false),
    action("terminal", at, "error"),
    action("read_file", at),
  ];
  assert.equal((await send({ profile: "bora", args: { actions } })).status, 200);
  const bots = { bots: [boraId], days: 7 };
  const { obstacles, more } = await listObstacles(store.db, bots, async () => new Set(), noLook);
  assert.equal(more, 0);
  assert.deepEqual(
    obstacles.map((each) => [each.action, each.reason, each.times]),
    [
      ["company.setPolicy", "Only an owner changes this.", 2],
      ["company.setPolicy", null, 1],
    ],
    "a command that only failed is no obstacle",
  );
});

test("a batch without the channel's token, or with a call the plugin cannot make, keeps nothing", async () => {
  const batch = { profile: "bora", args: { actions: [action("terminal", Date.now())] } };
  assert.equal((await send(batch, "another-token")).status, 401);
  const unnamed = { ...action("terminal", Date.now()), tool: "" };
  assert.equal((await send({ profile: "bora", args: { actions: [unnamed] } })).status, 422);
  assert.equal((await send({ ...batch, profile: "../bora" })).status, 422);
  assert.deepEqual(
    (await listActions(store.db, { botId: boraId, limit: 10 }, anyone, noLook)).actions,
    [],
  );
});

test("a conversation's summaries stay with whoever may open it; a routine's are the Bot's own work", async () => {
  const now = Date.now();
  const actions = [
    { ...action("web_search", now - 2), session: "private-chat" },
    { ...action("read_file", now - 1), session: "routine-run", unattended: true },
    action("todo", now),
  ];
  assert.equal((await send({ profile: "bora", args: { actions } })).status, 200);
  const page = await listActions(
    store.db,
    { botId: boraId, limit: 10 },
    async () => new Set(),
    noLook,
  );
  assert.deepEqual(
    page.actions.map((each) => [each.tool, each.summary]),
    [
      ["todo", null],
      ["read_file", "read_file summary"],
      ["web_search", null],
    ],
  );
  const looked = await listActions(
    store.db,
    { botId: boraId, limit: 10 },
    async () => new Set(),
    async () => (row) => row.session === "routine-run",
  );
  assert.deepEqual(
    looked.actions.map((each) => each.summary),
    [null, null, null],
    "another person's look keeps its words",
  );
});
