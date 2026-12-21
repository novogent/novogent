import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import type { Ask, HermesHub } from "@novogent/hermes";

import {
  AnswerNotUndoable,
  keepAnswerPatterns,
  listAnswers,
  recordAnswer,
  undoAnswer,
} from "./answers";
import { readAnswerMark } from "./decision-mark";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";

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

async function fakeHub() {
  const sent: { profile: string; text: string; topic: string | null | undefined }[] = [];
  const allowlist = { ada: ["rm -rf", "git push --force"] };
  const hub = {
    bot: (profile: string) => ({
      send: async (text: string, options: { topic?: string | null }) => {
        sent.push({ profile, text, topic: options.topic });
      },
    }),
    api: {
      request: async (
        method: string,
        _path: string,
        options: { body?: unknown; profile?: string },
      ) => {
        assert.equal(options.profile, "ada");
        if (method === "GET") return { command_allowlist: allowlist.ada };
        const body = options.body as { config: { command_allowlist: string[] } };
        allowlist.ada = body.config.command_allowlist;
        return { ok: true };
      },
    },
  } as unknown as HermesHub;
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  return { hub, sent, allowlist, ada: botIdOf(hub, "ada"), bora: botIdOf(hub, "bora") };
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

test("a question's answer is listed and taken back by telling the Bot in the chat it was asked in", async () => {
  const { hub, sent, ada } = await fakeHub();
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
    undoAnswer(store.db, hub, { id: "u2", name: "Ece" }, kept.id),
    AnswerNotUndoable,
  );

  const back = await undoAnswer(store.db, hub, deniz, kept.id);
  assert.equal(back.undone, true);
  assert.equal(sent.length, 1);
  assert.equal(sent[0]?.profile, "ada");
  assert.equal(sent[0]?.topic, "t1");
  const mark = readAnswerMark(sent[0]?.text ?? "");
  assert.equal(mark?.id, kept.id);
  assert.match(mark?.rest ?? "", /takes back the answer "30" to your question "How many days\?"/);
  // Once back, it is listed as such and cannot be taken back twice.
  assert.equal((await listAnswers(store.db, "u1", 0))[0]?.undone, true);
  await assert.rejects(undoAnswer(store.db, hub, deniz, kept.id), AnswerNotUndoable);
});

test("an always approval leaves the Bot's allowlist once Hermes named its patterns; a once approval cannot come back", async () => {
  const { hub, allowlist, sent, ada, bora } = await fakeHub();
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
  await undoAnswer(store.db, hub, deniz, always.id);
  assert.deepEqual(allowlist.ada, ["git push --force"]);
  assert.equal(sent.length, 0);

  const once = await recordAnswer(store.db, "u1", {
    botId: ada,
    topic: null,
    ask: approval("p2"),
    answer: { kind: "approval", choice: "once" },
  });
  await assert.rejects(undoAnswer(store.db, hub, deniz, once.id), AnswerNotUndoable);
});

test("approval callbacks match a single request on one Bot despite parallel answers and replays", async () => {
  const { ada, bora } = await fakeHub();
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
