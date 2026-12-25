import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { decision } from "@novogent/db/schema/company";
import { createTestDatabase } from "@novogent/db/testing";
import { ChatNotExported, HermesHub, NoSuchTopic } from "@novogent/hermes";
import { call } from "@orpc/server";

import { testConversation, testPerson } from "../access/access.fixtures";
import { chatHistoryRouter } from "../routers/chat-history";
import { executeHistory, historyAction, historyResult } from "./history-actions";
import { bindCompanion, botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";

async function setup(t: TestContext) {
  const store = createTestDatabase();
  const { db } = store;
  const install = { bin: "unused", agentDir: "unused" };
  const first = new HermesHub({ install: { ...install, home: "first" } });
  const second = new HermesHub({ install: { ...install, home: "second" } });
  t.after(async () => {
    await Promise.all([first.close(), second.close()]);
    store.close();
  });
  await bindTestProfiles(db, first, ["default", "ada"]);
  second.discover = async () => ({ ...(await first.discover()), identity: "b".repeat(32) });
  await bindCompanion(db, second);
  const primaryId = botIdOf(first, "ada");
  const botId = botIdOf(second, "ada");
  const context = {
    db,
    session: await testPerson(db, "owner", { owner: true, on: [primaryId, botId] }),
    trustedOrigins: [],
    hermes: async (id?: string) => (id === botId ? second : first),
  };
  for (const id of [primaryId, botId]) await testConversation(db, "owner", id, "orders");
  return { context, first, second, primaryId, botId };
}

test("the history wire accepts profile names but no Bot IDs, profile overrides or step decisions", () => {
  const action = { op: "history", topic: null, limit: 100 };
  assert.equal(historyAction.safeParse({ ...action, profile: "ada" }).success, false);
  assert.equal(historyAction.safeParse({ ...action, limit: 501 }).success, false);
  const page = { op: "history", cursor: null };
  const message = { kind: "message", role: "user", text: "Ready", id: "1", rowId: 1, at: null };
  const raw = { ...message, teammate: "ada", board: [{ kind: "done", card: "c", bot: "ada" }] };
  assert.deepEqual(historyResult.parse({ ...page, items: [raw] }), { ...page, items: [raw] });
  const spoof = { ...message, teammate: `b~${"a".repeat(32)}` };
  assert.equal(historyResult.safeParse({ ...page, items: [spoof] }).success, false);
  const step = { kind: "step", id: "1", tool: "escalate", at: null, ok: true, decision: "other" };
  assert.equal(historyResult.safeParse({ ...page, items: [step] }).success, false);
});

test("history resolves names and escalation steps on the verified home at the time of each message", async (t) => {
  const { context, first, second, primaryId, botId } = await setup(t);
  const timestamp = Math.ceil(Date.now() / 1000);
  const title = "Renew?";
  for (const id of [primaryId, botId]) {
    await context.db.insert(decision).values({
      id: `choice-${id}`,
      botId: id,
      actorKind: "bot",
      actorId: id,
      kind: "escalation",
      status: "pending",
      title,
      createdAt: new Date(timestamp * 1000),
    });
  }
  const row = { role: "user", text: "Message from Main (@hermes): Ready", timestamp };
  const fields = { topic: "orders", limit: 4, cursor: "older" };
  for (const hub of [first, second]) {
    hub.bot("ada").history = async (options) => {
      assert.deepEqual(options, fields);
      return {
        rows: [
          { ...row, timestamp: 1 },
          row,
          { role: "user", text: "* @default Kanban card-1 done", timestamp },
          { role: "tool", name: "escalate", text: "Recorded", args: { title }, timestamp },
        ],
        nextCursor: "earlier",
      };
    };
    const id = botIdOf(hub, "ada");
    const owner = botIdOf(hub, "default");
    const page = await call(chatHistoryRouter.history, { botId: id, ...fields }, { context });
    const [early, message, board, step] = page.items;
    assert.equal(page.cursor, "earlier");
    assert.ok(early?.kind === "message" && early.via === "teammate" && !early.teammate);
    assert.ok(message?.kind === "message" && message.teammate === owner);
    assert.ok(board?.kind === "message" && board.board?.[0]?.bot === owner);
    assert.ok(step?.kind === "step" && step.decision === `choice-${id}`);
  }
});

test("a helper's steps come from the chat it was sent off in, and one of another chat has none", async (t) => {
  const { context, second, botId } = await setup(t);
  second.bot("ada").helperTranscript = async (id, topic) => {
    assert.equal(topic, "orders");
    if (id !== "sa-1") return null;
    return {
      rows: [
        { role: "user", text: "Find three ideas", timestamp: 1 },
        {
          role: "tool",
          name: "search_files",
          text: "3 files",
          args: { pattern: "x" },
          timestamp: 2,
        },
        { role: "assistant", text: "Found them", timestamp: 3 },
      ],
      running: false,
      more: false,
    };
  };
  const read = (id: string) =>
    call(chatHistoryRouter.helperSteps, { botId, topic: "orders", helper: { id } }, { context });
  const found = await read("sa-1");
  assert.deepEqual(
    found?.steps.map(({ tool, ok }) => [tool, ok]),
    [["search_files", true]],
  );
  assert.equal(await read("sa-other"), null);
});

test("export forwards the chosen topic, format and redaction and retains typed refusals", async (t) => {
  const { context, second, botId } = await setup(t);
  const bot = second.bot("ada");
  bot.exportChat = async (topic, format, redact) => {
    assert.deepEqual([topic, format, redact], ["orders", "html", false]);
    return "Stored chat";
  };
  const input = { botId, topic: "orders", format: "html", redact: false } as const;
  const save = () => call(chatHistoryRouter.export, input, { context });
  assert.deepEqual(await save(), { content: "Stored chat" });
  for (const [reason, code] of [
    ["too_large", "TOO_LARGE"],
    ["empty", "EMPTY"],
  ] as const) {
    bot.exportChat = async () => {
      throw new ChatNotExported(reason);
    };
    await assert.rejects(save(), { code });
  }
  const missing = async () => {
    throw new NoSuchTopic();
  };
  bot.exportChat = missing;
  bot.history = missing;
  await assert.rejects(save(), { code: "NOT_FOUND" });
  await assert.rejects(call(chatHistoryRouter.history, { botId, topic: "orders" }, { context }), {
    code: "NOT_FOUND",
  });
  const offline = new Error("offline");
  bot.history = async () => {
    throw offline;
  };
  await assert.rejects(
    executeHistory(second, "ada", { op: "history", topic: null, limit: 100 }),
    offline,
  );
});
