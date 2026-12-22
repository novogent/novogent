import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, test, type TestContext } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { auditEntry } from "@novogent/db/schema/company";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub, type Ask, type AskAnswer, type SubmitOptions } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { accessFor } from "../access/access";
import { testConversation, testGrant, testPerson } from "../access/access.fixtures";
import {
  AnswerNotUndoable,
  keepAnswerPatterns,
  listAnswers,
  recordAnswer,
  respondToAsk,
  undoAnswer,
} from "./answers";
import { readAnswerMark } from "./decision-mark";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { openShared } from "./shared";

// A person's answers to a Bot's asks, kept and taken back against a Hermes that takes messages
// and keeps one Bot's command allowlist.

let store: TestDatabase;
beforeEach(async () => {
  store = createTestDatabase();
  await store.db.insert(user).values([
    { id: "u1", name: "Deniz", email: "deniz@example.test" },
    { id: "u2", name: "Ece", email: "ece@example.test" },
  ]);
});
afterEach(() => store.close());

const deniz = { id: "u1", name: "Deniz" };
const permit = async () => undefined;
const accessOf = (userId: string) => accessFor({ db: store.db }, userId);
const forbidden = (error: unknown) => error instanceof ORPCError && error.code === "FORBIDDEN";

async function fakeHub(t: TestContext) {
  const sent: { profile: string; text: string; topic: string | null | undefined }[] = [];
  const allowlist = { ada: ["rm -rf", "git push --force"] };
  const hub = new HermesHub({ install: { home: "unused", bin: "unused", agentDir: "unused" } });
  t.after(() => hub.close());
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  const ada = botIdOf(hub, "ada");
  await testConversation(store.db, deniz.id, ada);
  await testConversation(store.db, deniz.id, ada, "t1", false);
  const bot = hub.bot("ada");
  t.mock.method(bot, "runningSubmission", async () => "person:u1/turn");
  t.mock.method(bot, "send", async (text: string, options: SubmitOptions) => {
    assert.deepEqual(options.onBehalfOf, { id: "person:u1", name: deniz.name });
    assert.ok(z.uuid().safeParse(options.operation).success);
    sent.push({ profile: bot.profile, text, topic: options.topic });
  });
  t.mock.method(
    hub.api,
    "request",
    async (method: string, path: string, options: { body?: unknown; profile?: string }) => {
      assert.equal(options.profile, "ada");
      assert.equal(path, "/api/config");
      if (method === "GET") return { command_allowlist: allowlist.ada };
      assert.equal(method, "PUT");
      const body = z
        .object({ config: z.object({ command_allowlist: z.array(z.string()) }) })
        .parse(options.body);
      allowlist.ada = body.config.command_allowlist;
      return { ok: true };
    },
  );
  const source = {
    db: store.db,
    hermes: async (id?: string) => {
      assert.equal(id, ada);
      return hub;
    },
  };
  return { source, bot, sent, allowlist, ada, bora: botIdOf(hub, "bora") };
}

const question: Ask = {
  kind: "question",
  id: "q1",
  sessionId: "s1",
  questions: [{ id: "a", text: "How many days?", choices: ["14", "30"], multiple: false }],
};
const approval = (id: string): Ask => ({
  kind: "approval",
  id,
  sessionId: "s1",
  choices: ["once", "session", "always", "deny"],
  target: "command",
  command: "rm -rf build",
});

test("a value reaches the Bot once and never enters the company's audit", async (t) => {
  const { source, bot, ada } = await fakeHub(t);
  const ask: Ask = { kind: "code", sessionId: "s1", id: "code1" };
  const access = await accessOf(deniz.id);
  const value = randomUUID();
  t.mock.method(bot, "openAsks", () => [ask]);
  const sent = t.mock.method(bot, "respond", async (id: string, answer: AskAnswer) => {
    assert.equal(id, ask.id);
    assert.ok(answer.kind === "value" && answer.value === value);
    return true;
  });
  const submit = () =>
    respondToAsk(source, access, {
      botId: ada,
      askId: ask.id,
      answer: { kind: "value", value },
    });
  const replies = await Promise.all([submit(), submit()]);
  assert.equal(replies.filter((reply) => reply.answered).length, 1);
  assert.equal(sent.mock.callCount(), 1);
  const rows = await store.db.select().from(auditEntry);
  assert.equal(rows.length, 1);
  assert.ok(!JSON.stringify(rows).includes(value));
  const [listed] = await listAnswers(store.db, deniz.id, 0);
  assert.equal(listed?.id, replies.find((reply) => reply.answered)?.answer);
  assert.deepEqual(
    [listed?.botId, listed?.kind, listed?.said, listed?.undo],
    [ada, "value", null, null],
  );
});

test("an ask in somebody else's conversation is answered by nobody but them", async (t) => {
  const { source, bot, ada } = await fakeHub(t);
  t.mock.method(bot, "openAsks", () => [approval("p1")]);
  const respond = t.mock.method(bot, "respond", async () => true);
  const answer = { kind: "approval", choice: "once" } as const;
  const missed = await respondToAsk(source, await accessOf("u2"), {
    botId: ada,
    askId: "p1",
    answer,
  });
  assert.deepEqual(missed, { answered: false, answer: null });
  assert.equal(respond.mock.callCount(), 0);
});

test("a settled ask leaves no tentative audit row and a dismissal creates none", async (t) => {
  const { source, bot, ada } = await fakeHub(t);
  let ask: Ask = approval("p1");
  t.mock.method(bot, "openAsks", () => [ask]);
  t.mock.method(bot, "respond", async () => ask.id === "p2");
  const access = await accessOf(deniz.id);
  const refused = await respondToAsk(source, access, {
    botId: ada,
    askId: ask.id,
    answer: { kind: "approval", choice: "once" },
  });
  assert.deepEqual(refused, { answered: false, answer: null });
  ask = approval("p2");
  const dismissed = await respondToAsk(source, access, {
    botId: ada,
    askId: ask.id,
    answer: { kind: "dismiss" },
  });
  assert.deepEqual(dismissed, { answered: true, answer: null });
  assert.deepEqual(await listAnswers(store.db, deniz.id, 0), []);
});

test("allowing a command for good is an owner's; a member allows it once", async (t) => {
  const { source, bot, ada } = await fakeHub(t);
  await testPerson(store.db, "boss", { owner: true });
  await testConversation(store.db, "boss", ada, "t2", false);
  const respond = t.mock.method(bot, "respond", async () => true);
  const answer = async (userId: string, choice: "once" | "always", sessionId: string) => {
    const ask = { ...approval("p1"), sessionId };
    t.mock.method(bot, "openAsks", (topic?: string | null) => (topic === null ? [] : [ask]));
    return respondToAsk(source, await accessOf(userId), {
      botId: ada,
      askId: "p1",
      answer: { kind: "approval", choice },
    });
  };
  await assert.rejects(answer("u1", "always", "t1"), forbidden);
  assert.equal(respond.mock.callCount(), 0);
  assert.equal((await answer("u1", "once", "t1")).answered, true);
  assert.equal((await answer("boss", "always", "t2")).answered, true);
});

test("in a shared topic only the turn's author answers its ask, and whoever left takes nothing back", async (t) => {
  const { source, bot, sent, ada } = await fakeHub(t);
  await testGrant(store.db, "u1", ada, "message", "share");
  await testPerson(store.db, "mert", { on: [ada] });
  await openShared(
    store.db,
    { kind: "person", id: "u1" },
    { id: "shared", kind: "topic", createdBy: "u1", botIds: [ada], people: ["u1", "mert"] },
  );
  const ask = { ...approval("p1"), sessionId: "shared" };
  t.mock.method(bot, "openAsks", (topic?: string | null) => (topic === null ? [] : [ask]));
  t.mock.method(bot, "respond", async () => true);
  const answer = async (userId: string) =>
    respondToAsk(source, await accessOf(userId), {
      botId: ada,
      askId: "p1",
      answer: { kind: "approval", choice: "once" },
    });
  await assert.rejects(answer("mert"), forbidden);
  assert.equal((await answer("u1")).answered, true);

  const kept = await recordAnswer(store.db, "u1", {
    botId: ada,
    topic: "shared",
    ask: question,
    answer: { kind: "question", answers: { a: "30" } },
  });
  await testGrant(store.db, "u1", ada, "message");
  await assert.rejects(undoAnswer(source, deniz, kept.id, undefined, permit), AnswerNotUndoable);
  assert.equal(sent.length, 0);
});

test("a question's answer is listed and taken back by telling the Bot in the chat it was asked in", async (t) => {
  const { source, sent, ada } = await fakeHub(t);
  const kept = await recordAnswer(store.db, "u1", {
    botId: ada,
    topic: "t1",
    ask: question,
    answer: { kind: "question", answers: { a: "30" } },
  });
  const [listed] = await listAnswers(store.db, "u1", 0);
  assert.deepEqual(
    { asked: listed?.asked, said: listed?.said, undo: listed?.undo },
    { asked: "How many days?", said: "30", undo: "tell" },
  );
  assert.deepEqual(await listAnswers(store.db, "u2", 0), []);
  await assert.rejects(
    undoAnswer(source, { id: "u2", name: "Ece" }, kept.id, undefined, permit),
    AnswerNotUndoable,
  );

  const back = await undoAnswer(source, deniz, kept.id, undefined, permit);
  assert.equal(back.undone, true);
  assert.equal(sent.length, 1);
  assert.equal(sent[0]?.profile, "ada");
  assert.equal(sent[0]?.topic, "t1");
  const mark = readAnswerMark(sent[0]?.text ?? "");
  assert.equal(mark?.id, kept.id);
  assert.match(mark?.rest ?? "", /takes back the answer "30" to your question "How many days\?"/);
  // Once back, it is listed as such and cannot be taken back twice.
  assert.equal((await listAnswers(store.db, "u1", 0))[0]?.undone, true);
  await assert.rejects(undoAnswer(source, deniz, kept.id, undefined, permit), AnswerNotUndoable);
});

test("an always approval leaves the Bot's allowlist once Hermes named its patterns; a once approval cannot come back", async (t) => {
  const { source, allowlist, sent, ada, bora } = await fakeHub(t);
  const always = await recordAnswer(store.db, "u1", {
    botId: ada,
    topic: null,
    ask: approval("p1"),
    approvalId: "first",
    answer: { kind: "approval", choice: "always" },
  });
  assert.equal((await listAnswers(store.db, "u1", 0))[0]?.undo, null);
  const report = { request: "first", patterns: ["rm -rf"] };
  assert.equal(await keepAnswerPatterns(store.db, bora, report), false);
  assert.equal(await keepAnswerPatterns(store.db, ada, report), true);
  assert.equal((await listAnswers(store.db, "u1", 0))[0]?.undo, "forget");
  const ece = { id: "u2", name: "Ece" };
  await assert.rejects(undoAnswer(source, ece, always.id, undefined, permit), AnswerNotUndoable);
  await undoAnswer(source, { ...ece, owner: true }, always.id, undefined, permit);
  assert.deepEqual(allowlist.ada, ["git push --force"]);
  assert.equal(sent.length, 0);

  const once = await recordAnswer(store.db, "u1", {
    botId: ada,
    topic: null,
    ask: approval("p2"),
    answer: { kind: "approval", choice: "once" },
  });
  await assert.rejects(undoAnswer(source, deniz, once.id, undefined, permit), AnswerNotUndoable);
});

test("approval callbacks match a single request on one Bot despite parallel answers and replays", async (t) => {
  const { ada, bora } = await fakeHub(t);
  const add = (botId: string, approvalId: string) =>
    recordAnswer(store.db, "u1", {
      botId,
      topic: null,
      ask: approval("transport"),
      approvalId,
      answer: { kind: "approval", choice: "always" },
    });
  const first = await add(ada, "a");
  await add(ada, "b");
  await add(bora, "a");
  const report = { request: "a", patterns: ["rm -rf"] };
  assert.equal(await keepAnswerPatterns(store.db, ada, { ...report, request: "transport" }), false);
  assert.equal(await keepAnswerPatterns(store.db, ada, report, Date.now() + 3 * 60_000), false);
  const claims = await Promise.all([
    keepAnswerPatterns(store.db, ada, report),
    keepAnswerPatterns(store.db, ada, report),
  ]);
  assert.equal(claims.filter(Boolean).length, 1);
  assert.equal(await keepAnswerPatterns(store.db, ada, { ...report, patterns: ["other"] }), false);
  const listed = await listAnswers(store.db, "u1", 0);
  assert.deepEqual(
    listed.filter((a) => a.undo === "forget").map((a) => a.id),
    [first.id],
  );
  await add(ada, "b");
  assert.equal(await keepAnswerPatterns(store.db, ada, { ...report, request: "b" }), false);
});
