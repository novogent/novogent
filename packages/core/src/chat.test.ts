import assert from "node:assert/strict";
import { test } from "node:test";

import type { ChatEvent, HistoryItem } from "@novogent/api/schemas/chat";

import { chatReducer, initialChatState, textOf, type ChatAction, type ChatState } from "./chat.ts";
import { timeline } from "./chat/timeline.ts";

const run = (actions: ChatAction[], from: ChatState = initialChatState) =>
  actions.reduce(chatReducer, from);
const event = (e: ChatEvent, at = 1): ChatAction => ({ type: "event", event: e, at });
const userRow = (text: string, at: number): HistoryItem => ({
  kind: "message",
  id: `u-${at}`,
  rowId: at,
  role: "user",
  text,
  at,
});

test("a streamed turn keeps its paragraphs and steps in order, then settles as one reply", () => {
  const s = run([
    { type: "sent", id: "1", text: "hi", at: 1000 },
    event({ type: "turn.start", at: 2000 }),
    event({ type: "text", text: "Let me " }),
    event({ type: "text", text: "look." }),
    event({ type: "step.start", id: "t1", tool: "web_search", at: 3000, args: { query: "x" } }),
    event({ type: "step.end", id: "t1", ok: true, seconds: 1.2 }),
    event({ type: "text.break" }),
    event({ type: "text", text: "Found it." }),
  ]);
  assert.equal(s.state, "working");
  assert.deepEqual(
    s.turn?.parts.map((p) => p.kind),
    ["text", "step", "text"],
  );
  assert.equal(s.turn && textOf(s.turn), "Let me look.\n\nFound it.");
  assert.equal(s.turn?.steps.t1?.status, "done");

  const done = chatReducer(s, event({ type: "turn.end", status: "complete", text: "" }, 5000));
  assert.equal(done.turn, null);
  assert.equal(done.state, "done");
  assert.equal(
    done.settled && textOf(done.settled),
    "Let me look.\n\nFound it.",
    "the reply stays as written",
  );
  assert.equal(done.pending.length, 1, "the sent message waits for the stored history");

  const stored = chatReducer(done, { type: "history", items: [userRow("hi", 2)], cursor: null });
  assert.equal(stored.pending.length, 0, "the stored history now holds the sent message");
});

test("reasoning alone reads as thinking, a running step or helper as working", () => {
  const thinking = run([
    event({ type: "turn.start", at: 1 }),
    event({ type: "reasoning", text: "hmm" }),
  ]);
  assert.equal(thinking.state, "thinking");
  const helper = chatReducer(
    thinking,
    event({
      type: "helper",
      id: "h1",
      goal: "Find recipes",
      index: 0,
      count: 2,
      status: "running",
    }),
  );
  assert.equal(helper.state, "working");
  assert.equal(helper.helpers.h1?.goal, "Find recipes");
});

test("an open ask makes the Bot wait for the person until it closes", () => {
  const ask = {
    kind: "approval" as const,
    id: "request:1",
    choices: ["once" as const, "deny" as const],
    target: "command" as const,
    command: "rm -rf build",
  };
  const waiting = run([event({ type: "turn.start", at: 1 }), event({ type: "ask.open", ask })]);
  assert.equal(waiting.state, "waiting");
  assert.equal(run([event({ type: "ask.open", ask })], waiting).asks.length, 1, "no duplicate");
  const answered = chatReducer(
    waiting,
    event({ type: "ask.close", id: ask.id, outcome: "answered" }),
  );
  assert.equal(answered.state, "thinking");
  assert.deepEqual(
    answered.turn?.parts.map((p) => p.kind),
    [],
    "an ask closed elsewhere leaves the chat",
  );
});

test("the plan never goes back to an older revision and disappears when emptied", () => {
  const items = [{ id: "1", text: "Plan meals", status: "in_progress" as const }];
  const s = run([
    event({ type: "turn.start", at: 1 }),
    event({ type: "plan", items, revision: 3 }),
    event({ type: "plan", items: [], revision: 2 }),
  ]);
  assert.equal(s.turn?.plan?.revision, 3);
  const emptied = chatReducer(s, event({ type: "plan", items: [], revision: 4 }));
  assert.equal(emptied.turn?.plan, null);
});

test("a stop ends the turn as interrupted and withdraws its questions", () => {
  const ask = {
    kind: "question" as const,
    id: "request:2",
    questions: [{ id: "q", text: "Which?", choices: ["A", "B"], multiple: false }],
  };
  const s = run([
    event({ type: "turn.start", at: 1 }),
    event({ type: "ask.open", ask }),
    event({ type: "turn.end", status: "interrupted", text: "" }),
  ]);
  assert.equal(s.ended?.status, "interrupted");
  assert.equal(s.asks.length, 0);
  assert.equal(s.state, "idle");
});

test("a failed send stays visible as failed", () => {
  const s = run([
    { type: "sent", id: "1", text: "hello", at: 1 },
    { type: "sendFailed", id: "1" },
  ]);
  assert.equal(s.error, "send_failed");
  assert.equal(s.pending[0]?.state, "failed");
  assert.equal(s.state, "idle");
});

test("a queued message the reply declined as it ended shows as not sent, with its new words and out of the queue", () => {
  const s = run([
    { type: "sent", id: "m1", text: "first", at: 1 },
    { type: "accepted", id: "m1", mode: "queued", queueId: "a1" },
    { type: "takingBack", id: "m1", how: "again" },
    { type: "sendFailed", id: "m1", notTaken: true, text: "first, now" },
  ]);
  assert.equal(s.error, "not_taken");
  assert.deepEqual(
    s.pending.map((m) => [m.text, m.state, m.queueId, m.takingBack]),
    [["first, now", "failed", undefined, undefined]],
  );
});

test("a message sent again with new words drops it and what followed, shows the new words at once and keeps them through the server's echo", () => {
  const reply: HistoryItem = {
    kind: "message",
    id: "a-3",
    rowId: 3,
    role: "assistant",
    text: "Fake reply: second",
    at: 3,
  };
  const s = run([
    { type: "history", items: [userRow("first", 1), userRow("second", 2), reply], cursor: null },
    { type: "rewound", rowId: 2, id: "m1", text: "second, better", at: 4 },
    { type: "accepted", id: "m1", mode: "sent" },
    event({
      type: "said",
      id: "s1",
      clientId: "m1",
      text: "second, better",
      author: { name: "Sam" },
      at: 4,
      mode: "sent",
    }),
  ]);
  assert.deepEqual(
    s.items.map((item) => item.id),
    ["u-1"],
  );
  assert.deepEqual(
    s.pending.map((m) => [m.id, m.text, m.state]),
    [["m1", "second, better", "sent"]],
  );
});

test("an edit of a row the page no longer holds keeps the history and still shows the new words", () => {
  const s = run([
    { type: "history", items: [userRow("first", 1)], cursor: null },
    { type: "rewound", rowId: 9, id: "m1", text: "again", at: 2 },
  ]);
  assert.deepEqual(
    s.items.map((item) => item.id),
    ["u-1"],
  );
  assert.equal(s.pending[0]?.state, "sending");
});

test("older pages go in front without repeating rows", () => {
  const s = run([
    { type: "history", items: [userRow("b", 2), userRow("c", 3)], cursor: "next" },
    { type: "older", items: [userRow("a", 1), userRow("b", 2)], cursor: null },
  ]);
  assert.deepEqual(
    s.items.map((item) => item.id),
    ["u-1", "u-2", "u-3"],
  );
  assert.equal(s.cursor, null);
});

test("reading the newest page again keeps the older pages it meets, and drops those it does not", () => {
  const loaded: ChatAction[] = [
    { type: "history", items: [userRow("b", 2), userRow("c", 3)], cursor: "next" },
    { type: "older", items: [userRow("a", 1)], cursor: "further" },
  ];
  const ids = (s: ChatState) => s.items.map((item) => item.id);
  const met = run([
    ...loaded,
    { type: "history", items: [userRow("c", 3), userRow("d", 4)], cursor: "newer" },
  ]);
  assert.deepEqual(ids(met), ["u-1", "u-2", "u-3", "u-4"]);
  assert.equal(met.cursor, "further");
  const apart = run([...loaded, { type: "history", items: [userRow("f", 6)], cursor: "newer" }]);
  assert.deepEqual(ids(apart), ["u-6"]);
  assert.equal(apart.cursor, "newer");
});

test("an answer given here leaves a receipt where the ask was, and a failed answer brings it back", () => {
  const ask = {
    kind: "approval" as const,
    id: "prompt:1",
    choices: ["once" as const, "deny" as const],
    target: "command" as const,
  };
  const open = run([event({ type: "turn.start", at: 1 }), event({ type: "ask.open", ask })]);
  const answered = chatReducer(open, {
    type: "answered",
    askId: ask.id,
    receipt: { kind: "approval", choice: "once" },
  });
  assert.equal(answered.asks.length, 0);
  assert.equal(answered.state, "thinking", "the Bot goes on at once");
  assert.deepEqual(answered.receipts[ask.id], { kind: "approval", choice: "once" });
  const closed = chatReducer(
    answered,
    event({ type: "ask.close", id: ask.id, outcome: "answered" }),
  );
  assert.deepEqual(
    closed.turn?.parts.map((p) => p.kind),
    ["ask"],
    "the receipt stays in the turn",
  );
  const failed = chatReducer(answered, { type: "answerFailed", askId: ask.id });
  assert.equal(failed.asks.length, 1);
  assert.equal(failed.receipts[ask.id], undefined);
  assert.equal(failed.state, "waiting");
});

test("a question that closes at its deadline shows as missed; one answered elsewhere disappears", () => {
  const question = {
    kind: "question" as const,
    id: "prompt:q",
    questions: [{ id: "answer", text: "Which?", choices: ["A"], multiple: false }],
    expiresAt: 90_000,
  };
  const open = run([
    event({ type: "turn.start", at: 1 }),
    event({ type: "ask.open", ask: question }),
  ]);
  const missed = chatReducer(
    open,
    event({ type: "ask.close", id: question.id, outcome: "settled" }, 89_000),
  );
  assert.deepEqual(missed.receipts[question.id], { kind: "missed" });
  assert.deepEqual(
    missed.turn?.parts.map((p) => p.kind),
    ["ask"],
  );
  const elsewhere = chatReducer(
    open,
    event({ type: "ask.close", id: question.id, outcome: "settled" }, 5_000),
  );
  assert.equal(elsewhere.receipts[question.id], undefined);
  assert.deepEqual(elsewhere.turn?.parts, []);
});

test("a message sent while a question waits replaces it, and the stop it causes has no note", () => {
  const question = {
    kind: "question" as const,
    id: "prompt:q",
    questions: [{ id: "answer", text: "Which?", choices: [], multiple: false }],
  };
  const s = run([
    event({ type: "turn.start", at: 1 }),
    event({ type: "ask.open", ask: question }),
    { type: "sent", id: "m", text: "Never mind, do B", at: 2, insteadOfAnswer: true },
    event({ type: "turn.end", status: "interrupted", text: "" }),
  ]);
  assert.deepEqual(s.receipts[question.id], { kind: "instead" });
  assert.equal(s.ended?.status, "interrupted");
  assert.equal(s.ended?.quiet, true);
  const later = run(
    [
      event({ type: "turn.start", at: 3 }),
      event({ type: "turn.end", status: "interrupted", text: "" }),
    ],
    s,
  );
  assert.equal(later.ended?.quiet, undefined, "only that one stop is quiet");
});

test("a message the queue lists before its send comes back shows once", () => {
  const queued = run([
    event({ type: "turn.start", at: 1 }),
    { type: "sent", id: "m", text: "after that, a list", at: 2 },
    event({ type: "queue", items: [{ id: "q1", text: "after that, a list" }] }),
  ]);
  assert.equal(queued.pending.length, 1);
  assert.equal(queued.pending[0]?.state, "queued");
  assert.equal(queued.pending[0]?.queueId, "q1", "it can be taken back already");
  const accepted = chatReducer(queued, {
    type: "accepted",
    id: "m",
    mode: "queued",
    queueId: "q1",
  });
  assert.deepEqual(
    accepted.pending.map((message) => [message.id, message.state]),
    [["m", "queued"]],
  );
});

test("a message the server took reads as sent at once, not after the reply ends", () => {
  const sending = run([{ type: "sent", id: "m", text: "what do you know?", at: 1 }]);
  assert.equal(sending.pending[0]?.state, "sending");
  const taken = chatReducer(sending, { type: "accepted", id: "m", mode: "sent" });
  assert.equal(taken.pending[0]?.state, "sent");
  assert.equal(taken.state, "thinking", "the face waits for the turn the message starts");
  const failed = run([
    { type: "sent", id: "n", text: "again", at: 2 },
    { type: "sendFailed", id: "n" },
  ]);
  assert.equal(failed.pending[0]?.state, "failed", "a refused send never reads as sent");
});

for (const mode of ["redirected", "steered"] as const) {
  test(`a ${mode} message stays visible until the history holds it`, () => {
    const s = run([
      event({ type: "turn.start", at: 1 }),
      { type: "sent", id: "m", text: "also check B", at: 2 },
      { type: "accepted", id: "m", mode },
    ]);
    assert.equal(s.pending[0]?.state, mode);
    const stored = chatReducer(s, {
      type: "history",
      items: [userRow("also check B", 3)],
      cursor: null,
    });
    assert.equal(stored.pending.length, 0);
  });
}

test("helpers at work outlive the turn that sent them, a stopped one too", () => {
  const helper = (status: "queued" | "running" | "done", id = "h") =>
    event({
      type: "helper",
      id,
      goal: "Find",
      index: 0,
      count: 1,
      status,
      tool: "search_files",
    });
  const out = run([
    event({ type: "turn.start", at: 1 }),
    helper("running"),
    event({ type: "turn.end", status: "complete", text: "Sent them off" }),
  ]);
  assert.equal(out.helpers.h?.status, "running");
  assert.equal(out.state, "working", "a helper still out keeps the Bot at work");
  assert.equal(chatReducer(out, helper("done")).helpers.h?.status, "done");
  const stopped = run([
    event({ type: "turn.start", at: 1 }),
    helper("running"),
    helper("queued", "next"),
    event({ type: "turn.end", status: "interrupted", text: "" }),
  ]);
  assert.equal(stopped.helpers.h?.status, "running");
  assert.equal(stopped.helpers.next?.status, "stopped");
});

test("a waiting line clears once the turn moves on", () => {
  const s = run([
    event({ type: "turn.start", at: 1 }),
    event({ type: "status", kind: "waiting", text: "12m", until: 60_000, limit: true }),
  ]);
  assert.equal(s.turn?.status?.kind, "waiting");
  assert.equal(chatReducer(s, event({ type: "text", text: "Back" })).turn?.status, null);
});

test("summary progress ends when the Bot resumes without a summary result", () => {
  const progress = event({ type: "status", kind: "summarizing", text: "Working" });
  const state = run([event({ type: "turn.start", at: 1 }), progress, progress]);
  assert.equal(state.turn?.status?.kind, "summarizing");
  for (const action of [
    event({ type: "text", text: "Back" }),
    event({ type: "reasoning", text: "Thinking" }),
    event({ type: "step.start", id: "t1", tool: "read_file", at: 2 }),
  ]) {
    assert.equal(chatReducer(state, action).turn?.status, null);
  }
  const note = event({ type: "status", kind: "note", text: "Context limited" });
  assert.equal(
    run([note, event({ type: "text", text: "Back" })], state).turn?.status?.kind,
    "note",
  );
});

test("a note that comes after the turn ended does not show the Bot at work", () => {
  const s = run([
    event({ type: "turn.start", at: 1 }),
    event({ type: "turn.end", status: "complete", text: "Done" }),
    event({ type: "status", kind: "note", text: "Goal paused" }),
  ]);
  assert.equal(s.turn, null);
  assert.equal(s.state, "done");
});

test("the turn that ended stays until the history holds its reply", () => {
  const done = run([
    event({ type: "turn.start", at: 1000 }),
    event({ type: "text", text: "Done" }),
    event({ type: "turn.end", status: "complete", text: "Done", assistantRowId: 7 }),
  ]);
  assert.ok(done.settled);
  const stale = chatReducer(done, { type: "history", items: [userRow("hi", 1)], cursor: null });
  assert.ok(stale.settled, "a history without the reply keeps it");
  const reply: HistoryItem = {
    kind: "message",
    id: "7",
    rowId: 7,
    role: "assistant",
    text: "Done",
    at: 2,
  };
  const held = chatReducer(done, { type: "history", items: [reply], cursor: null });
  assert.equal(held.settled, null);
});

test("a side answer that arrives before its question was recorded keeps its text", () => {
  const s = run([
    event({ type: "aside", id: "t1", text: "42" }),
    { type: "asideAsked", id: "t1", kind: "btw", question: "meaning?", at: 5 },
  ]);
  assert.deepEqual(
    s.asides.map((a) => [a.question, a.text]),
    [["meaning?", "42"]],
  );
});

test("a background request runs, fails with its reason, and a resync waits for the server's copy", () => {
  const asked = event({
    type: "background",
    id: "bg_1",
    request: "Check stock",
    status: "running",
    at: 5,
  });
  const failed = run([
    asked,
    event({ type: "background", id: "bg_1", status: "failed", text: "model unavailable", at: 9 }),
  ]);
  assert.deepEqual(
    failed.asides.map((a) => [a.kind, a.question, a.text, a.failed]),
    [["background", "Check stock", "model unavailable", true]],
  );
  assert.equal(run([asked]).asides[0]?.text, undefined, "running: no result yet");
  assert.deepEqual(chatReducer(failed, event({ type: "sync", running: false })).asides, []);
});

test("a queued message edited or sent now stays while it leaves the queue, then takes its new id or state", () => {
  const changing = run([
    { type: "sent", id: "m1", text: "first", at: 1 },
    { type: "accepted", id: "m1", mode: "queued", queueId: "a1" },
    { type: "takingBack", id: "m1", how: "again" },
  ]);
  // Hermes's queue drops it and lists the edit before the answer to the change arrives.
  const listed = chatReducer(
    changing,
    event({ type: "queue", items: [{ id: "a9", text: "first, edited" }] }),
  );
  const edited = chatReducer(listed, {
    type: "requeued",
    id: "m1",
    text: "first, edited",
    mode: "queued",
    queueId: "a9",
  });
  assert.deepEqual(
    edited.pending.map((m) => [m.id, m.text, m.state, m.queueId, m.takingBack]),
    [["m1", "first, edited", "queued", "a9", undefined]],
    "one copy, the person's own",
  );
  const left = chatReducer(changing, event({ type: "queue", items: [] }));
  const steered = chatReducer(left, { type: "requeued", id: "m1", text: "first", mode: "steered" });
  assert.deepEqual(
    steered.pending.map((m) => [m.state, m.queueId]),
    [["steered", undefined]],
  );
});

test("a connection card keeps its newest frame, stays where it was opened, and a settled one leaves", async () => {
  const { looseConnections } = await import("./chat/timeline.ts");
  const frame = (seq: number, settled = false) => ({
    id: "op1",
    seq,
    deadlineAt: 10_000,
    settled,
    targets: [],
    suggested: ["github"],
  });
  const s = run([
    event({ type: "turn.start", at: 1 }),
    event({ type: "connection", operation: frame(2) }),
    event({ type: "connection", operation: frame(1) }),
  ]);
  assert.equal(s.connections.op1?.seq, 2, "an older frame is dropped");
  assert.deepEqual(
    s.turn?.parts.map((p) => p.kind),
    ["connection"],
  );
  assert.equal(looseConnections(s).length, 0, "the turn holds it");
  const restored = run([event({ type: "connection", operation: frame(3) })]);
  assert.equal(looseConnections(restored).length, 1, "with no turn it is drawn after the thread");
  const settled = chatReducer(restored, event({ type: "connection", operation: frame(4, true) }));
  assert.equal(looseConnections(settled).length, 0);
});

test("a message sent after the reply waits under it, then shows above its own turn", () => {
  const queued = run([
    event({ type: "turn.start", at: 1000 }),
    { type: "sent", id: "m1", text: "and then this", at: 2000 },
    { type: "accepted", id: "m1", mode: "queued", queueId: "a2" },
    event({ type: "queue", items: [{ id: "a2", text: "and then this" }] }, 2100),
  ]);
  assert.deepEqual(
    queued.pending.map((m) => [m.id, m.state, m.queueId]),
    [["m1", "queued", "a2"]],
  );
  assert.equal(queued.state, "thinking", "the queue does not change the face");

  // A history page read before its turn starts cannot hold it, even with the same words.
  const reloaded = chatReducer(queued, {
    type: "history",
    items: [userRow("and then this", 1)],
    cursor: null,
  });
  assert.equal(reloaded.pending.length, 1);

  const started = run(
    [
      event({ type: "turn.end", status: "complete", text: "one" }, 3000),
      event({ type: "turn.start", at: 3100 }),
      event({ type: "queue", items: [], started: ["a2"] }, 3200),
    ],
    queued,
  );
  assert.deepEqual(
    started.pending.map((m) => [m.id, m.state]),
    [["m1", "sent"]],
  );
});

test("a queued message taken back here goes, one dropped elsewhere stays as not sent, and one queued elsewhere appears once", () => {
  const s = run([
    event({ type: "turn.start", at: 1000 }),
    { type: "sent", id: "m1", text: "later", at: 2000 },
    // The queue named the message before the send's answer came back.
    event({ type: "queue", items: [{ id: "a2", text: "later" }] }, 2050),
    { type: "accepted", id: "m1", mode: "queued", queueId: "a2" },
    event(
      {
        type: "queue",
        items: [
          { id: "a2", text: "later" },
          { id: "a3", text: "from the phone" },
        ],
      },
      2200,
    ),
  ]);
  assert.deepEqual(
    s.pending.map((m) => [m.id, m.queueId]),
    [
      ["m1", "a2"],
      ["queued-a3", "a3"],
    ],
  );

  // Taken back here, the message goes; dropped elsewhere, it stays as not sent.
  const takingBack = chatReducer(s, { type: "takingBack", id: "m1", how: "away" });
  const left = chatReducer(takingBack, event({ type: "queue", items: [] }, 2300));
  assert.deepEqual(
    left.pending.map((m) => [m.id, m.state]),
    [["queued-a3", "failed"]],
  );
});

const assistantRow = (text: string, at: number, rowId = at): HistoryItem => ({
  kind: "message",
  id: `a-${at}`,
  rowId,
  role: "assistant",
  text,
  at,
});

test("after a reconnect, a reply that ended out of sight shows once, from the stored history", () => {
  const away = run([
    { type: "sent", id: "1", text: "hi", at: 1000 },
    event({ type: "turn.start", at: 2000 }),
    event({ type: "text", text: "Half a re" }),
    event({
      type: "helper",
      id: "h1",
      goal: "Look it up",
      index: 0,
      count: 1,
      status: "running",
    }),
  ]);
  assert.equal(away.state, "working");
  // The stream opens again: the history is read first, then the snapshot says no turn runs.
  const reloaded = chatReducer(away, {
    type: "history",
    items: [userRow("hi", 2), assistantRow("Half a reply, then the rest.", 4)],
    cursor: null,
  });
  const synced = chatReducer(reloaded, event({ type: "sync", running: false }, 9000));
  assert.equal(synced.turn, null, "the turn that ended out of sight no longer runs");
  assert.equal(synced.settled, null, "the stored reply stands for it, so it is not shown twice");
  assert.equal(synced.pending.length, 0);
  assert.deepEqual(synced.helpers, {}, "a helper the server no longer holds as out is gone");
  assert.equal(synced.state, "idle");
});

test("after a reconnect, a running turn is rebuilt from the snapshot without doubling its text", () => {
  const ask = {
    kind: "approval" as const,
    id: "request:1",
    choices: ["once" as const, "deny" as const],
    target: "command" as const,
    command: "ls",
    description: "list",
  };
  const before = run([
    event({ type: "turn.start", at: 2000 }),
    event({ type: "text", text: "Working on " }),
    event({ type: "ask.open", ask }),
  ]);
  const replayed = run(
    [
      event({ type: "sync", running: true }, 9000),
      event({ type: "turn.start", at: 2000 }),
      event({ type: "text", text: "Working on it." }),
    ],
    before,
  );
  assert.equal(replayed.turn && textOf(replayed.turn), "Working on it.");
  assert.equal(replayed.turn?.startedAt, 2000);
  assert.deepEqual(replayed.asks, [], "an ask closed out of sight is gone");
});

test("an ask answered here and replayed before the Bot took the answer stays answered", () => {
  const ask = {
    kind: "approval" as const,
    id: "request:2",
    choices: ["once" as const, "deny" as const],
    target: "command" as const,
    command: "ls",
    description: "list",
  };
  const answered = run([
    event({ type: "turn.start", at: 1 }),
    event({ type: "ask.open", ask }),
    { type: "answered", askId: ask.id, receipt: { kind: "approval", choice: "once" } },
  ]);
  const replayed = run(
    [
      event({ type: "sync", running: true }),
      event({ type: "turn.start", at: 1 }),
      event({ type: "ask.open", ask }),
    ],
    answered,
  );
  assert.deepEqual(replayed.asks, []);
  assert.ok(replayed.turn?.parts.some((part) => part.kind === "ask" && part.id === ask.id));
});

test("another person's message shows with their name until the history holds it", () => {
  const said = (clientId?: string) =>
    event({
      type: "said",
      id: "s1",
      ...(clientId ? { clientId } : {}),
      text: "Ship it",
      author: { name: "Ayşe", id: "person:a" },
      at: 5_000,
      mode: "sent",
    });
  const seen = run([said()]);
  assert.deepEqual(
    seen.pending.map((message) => [message.text, message.state, message.author?.name]),
    [["Ship it", "sent", "Ayşe"]],
  );
  const stored = chatReducer(seen, {
    type: "history",
    items: [userRow("Ship it", 6)],
    cursor: null,
  });
  assert.equal(stored.pending.length, 0);
});

test("the app that sent a message keeps its own copy when the chat echoes it", () => {
  const mine = run([
    // This device's clock runs ahead of the server's.
    { type: "sent", id: "c1", text: "Ship it", at: 9_000 },
    event({ type: "turn.start", at: 5_100 }),
    event({
      type: "said",
      id: "s1",
      clientId: "c1",
      text: "Ship it",
      author: { name: "Ayşe", id: "person:a" },
      at: 5_000,
      mode: "sent",
    }),
  ]);
  assert.equal(mine.pending.length, 1);
  assert.equal(mine.pending[0]?.author, undefined);
  assert.deepEqual(
    timeline(mine).map((entry) => entry.kind),
    ["time", "user", "turn"],
  );
});
