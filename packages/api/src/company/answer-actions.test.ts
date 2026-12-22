import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";

import { HermesHub, type Ask } from "@novogent/hermes";

import { answerAction, answerResult, executeAnswer } from "./answer-actions";

function home(t: TestContext) {
  const hub = new HermesHub({ install: { home: "unused", bin: "unused", agentDir: "unused" } });
  t.after(() => hub.close());
  return hub;
}

function offer(t: TestContext, hub: HermesHub) {
  const bot = hub.bot("ada");
  const ask: Ask = {
    kind: "approval",
    id: "p1",
    sessionId: "topic-1",
    target: "command",
    choices: ["once", "deny"],
    command: "open report",
  };
  t.mock.method(bot, "openAsks", (topic?: string | null) => (topic === null ? [] : [ask]));
  t.mock.method(bot, "approvalId", () => "request-1");
  t.mock.method(bot, "runningSubmission", async () => "person:u1/turn");
  return t.mock.method(bot, "respond", async () => true);
}

async function peek(hub: HermesHub) {
  const reply = await executeAnswer(hub, "ada", { op: "peek", askId: "p1" }, randomUUID());
  const result = answerResult.parse(JSON.parse(JSON.stringify(reply)));
  assert.ok(result.op === "peek" && result.pending);
  const { ask, handle, topic, approvalId, turnBy } = result.pending;
  assert.deepEqual(
    [ask.kind, ask.sessionId, approvalId, topic, turnBy],
    ["approval", "topic-1", "request-1", "topic-1", "person:u1"],
  );
  const action = answerAction.parse({
    op: "respond",
    askId: ask.id,
    sessionId: ask.sessionId,
    topic,
    approvalId,
    handle,
    answer: { kind: "approval", choice: "once" },
  });
  assert.ok(action.op === "respond");
  return action;
}

test("the session, topic, gateway approval and offered choices must match, even on a retry", async (t) => {
  const hub = home(t);
  const sent = offer(t, hub);
  const action = await peek(hub);
  const refused = { op: "respond", answered: false };
  const submit = (change: Partial<typeof action>) =>
    executeAnswer(hub, "ada", { ...action, ...change }, randomUUID());
  assert.deepEqual(await submit({ sessionId: "topic-2" }), refused);
  assert.deepEqual(await submit({ topic: null }), refused);
  assert.deepEqual(await submit({ approvalId: "request-2" }), refused);
  assert.deepEqual(await submit({ answer: { kind: "approval", choice: "always" } }), refused);
  assert.deepEqual(await submit({ answer: { kind: "value", value: randomUUID() } }), refused);
  assert.equal(sent.mock.callCount(), 0);
  assert.deepEqual(await Promise.all([submit({}), submit({})]), [
    { op: "respond", answered: true },
    refused,
  ]);
  assert.deepEqual(await submit({}), refused);
  assert.equal(sent.mock.callCount(), 1);
});

test("an identical ask on a namesake or replacement connection cannot consume a prior answer", async (t) => {
  const first = home(t);
  const second = home(t);
  offer(t, first);
  const namesake = offer(t, second);
  const action = await peek(first);
  const refused = { op: "respond", answered: false };
  assert.deepEqual(await executeAnswer(second, "ada", action, randomUUID()), refused);
  assert.equal(namesake.mock.callCount(), 0);
  first.retire("ada");
  const replacement = offer(t, first);
  assert.deepEqual(await executeAnswer(first, "ada", action, randomUUID()), refused);
  assert.equal(replacement.mock.callCount(), 0);
  const current = await peek(first);
  assert.deepEqual(await executeAnswer(first, "ada", current, randomUUID()), {
    op: "respond",
    answered: true,
  });
  assert.equal(replacement.mock.callCount(), 1);
});
