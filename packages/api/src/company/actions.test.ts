import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";

import { BOT_ACTION_DAYS } from "../schemas/actions";
import { listActions } from "./actions";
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

  const first = await listActions(store.db, { botId: boraId, limit: 2 }, anyone);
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
  );
  assert.deepEqual(
    second.actions.map((each) => each.tool),
    ["web_search"],
    "an action older than the kept days is not shown",
  );
  assert.equal(second.next, null);
});

test("a batch without the channel's token, or with a call the plugin cannot make, keeps nothing", async () => {
  const batch = { profile: "bora", args: { actions: [action("terminal", Date.now())] } };
  assert.equal((await send(batch, "another-token")).status, 401);
  assert.equal((await send({ profile: "bora", args: { actions: [] } })).status, 422);
  assert.equal((await send({ ...batch, profile: "../bora" })).status, 422);
  assert.deepEqual((await listActions(store.db, { botId: boraId, limit: 10 }, anyone)).actions, []);
});

test("a conversation's summaries stay with whoever may open it; a routine's are the Bot's own work", async () => {
  const now = Date.now();
  const actions = [
    { ...action("web_search", now - 2), session: "private-chat" },
    { ...action("read_file", now - 1), session: "routine-run", unattended: true },
    action("todo", now),
  ];
  assert.equal((await send({ profile: "bora", args: { actions } })).status, 200);
  const page = await listActions(store.db, { botId: boraId, limit: 10 }, async () => new Set());
  assert.deepEqual(
    page.actions.map((each) => [each.tool, each.summary]),
    [
      ["todo", null],
      ["read_file", "read_file summary"],
      ["web_search", null],
    ],
  );
});
