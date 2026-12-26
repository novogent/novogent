import assert from "node:assert/strict";
import { test } from "node:test";

import type { ChatEvent, HistoryItem } from "@novogent/api/schemas/chat";
import type { ListedRun } from "@novogent/api/schemas/routines";

import { chatReducer, initialChatState, type ChatAction, type ChatState } from "../chat.ts";
import { entryOfRow, lastUserRow, splitFailure, tellsStop, timeline } from "./timeline.ts";

const HOUR = 3600;
const user = (id: string, at: number, text = "hi"): HistoryItem => ({
  kind: "message",
  id,
  rowId: Number(id),
  role: "user",
  text,
  at,
});
const reply = (id: string, at: number, text = "ok"): HistoryItem => ({
  kind: "message",
  id,
  rowId: Number(id),
  role: "assistant",
  text,
  at,
});
const step = (
  id: string,
  at: number,
  extra: Partial<Extract<HistoryItem, { kind: "step" }>> = {},
): HistoryItem => ({
  kind: "step",
  id,
  tool: "read_file",
  at,
  ok: true,
  ...extra,
});
const withItems = (items: HistoryItem[]): ChatState =>
  chatReducer(initialChatState, { type: "history", items, cursor: null });

test("a reply's steps and paragraphs form one turn, with work lines between paragraphs", () => {
  const entries = timeline(
    withItems([
      user("1", 1000),
      step("s1", 1001),
      reply("2", 1002, "first"),
      step("s2", 1003),
      reply("3", 1004, "second"),
    ]),
  );
  const kinds = entries.map((entry) => entry.kind);
  assert.deepEqual(kinds, ["time", "user", "turn"]);
  const turn = entries[2];
  assert.ok(turn?.kind === "turn");
  assert.deepEqual(
    turn.groups.map((group) => group.kind),
    ["work", "text", "work", "text"],
  );
});

test("time headers follow a pause of an hour or a new day, never between a message and its reply", () => {
  const day = new Date(2026, 10, 2, 10, 0).getTime() / 1000;
  const entries = timeline(
    withItems([
      user("1", day),
      reply("2", day + 2 * HOUR),
      user("3", day + 2 * HOUR + 60),
      reply("4", day + 2 * HOUR + 70),
      user("5", day + 4 * HOUR),
    ]),
  );
  assert.deepEqual(
    entries.map((entry) => entry.kind),
    ["time", "user", "turn", "user", "turn", "time", "user"],
  );
});

test("helpers coming back show as the Bot picking the chat up, not as a person's message", () => {
  const entries = timeline(
    withItems([
      user("1", 1000),
      reply("2", 1001),
      {
        kind: "message",
        id: "3",
        rowId: 3,
        role: "user",
        text: "[ASYNC]",
        at: 1002,
        via: "helpers",
      },
      reply("4", 1003, "They are back"),
    ]),
  );
  assert.deepEqual(
    entries.map((entry) => entry.kind),
    ["time", "user", "turn", "wake", "turn"],
  );
});

test("a routine's result is a card under its name, with the Bot's review after it when handed", () => {
  const routine = (id: string, at: number, role: "user" | "assistant", text: string) =>
    ({
      kind: "message",
      id,
      rowId: Number(id),
      role,
      text,
      at,
      via: "routine",
      routine: "Weekly numbers",
    }) satisfies HistoryItem;
  const entries = timeline(
    withItems([
      user("1", 1000),
      reply("2", 1001),
      routine("3", 1002, "user", "Sales rose 4%."),
      reply("4", 1003, "Sales rose, nothing to do"),
      routine("5", 1004, "assistant", "Sales rose 5%."),
    ]),
  );
  assert.deepEqual(
    entries.map((entry) => entry.kind),
    ["time", "user", "turn", "routine", "turn", "routine"],
  );
  const results = entries.filter((entry) => entry.kind === "routine");
  assert.deepEqual(
    results.map((entry) => [entry.name, entry.text, entry.reviewed]),
    [
      ["Weekly numbers", "Sales rose 4%.", true],
      ["Weekly numbers", "Sales rose 5%.", false],
    ],
  );
});

const listed = (id: string, at: number, over: Partial<ListedRun> = {}): ListedRun => ({
  id,
  startedAt: at - 60_000,
  endedAt: at,
  outcome: "ok",
  output: `Run ${id}`,
  reason: null,
  decisions: [],
  botId: "ada",
  routineId: "r1",
  routine: "Daily pulse",
  result: "card",
  ...over,
});

test("a card routine's runs land in the chat where each ended, never twice or between a question and its answer", () => {
  const state = withItems([
    user("1", 1000),
    reply("2", 1010),
    {
      kind: "message",
      id: "3",
      rowId: 3,
      role: "assistant",
      text: "Already here",
      at: 2000,
      via: "routine",
      routine: "Daily pulse",
    },
    user("4", 3000),
    reply("5", 3060),
  ]);
  const entries = timeline(state, [
    listed("a", 1005_000),
    listed("b", 2000_000 + 30_000),
    listed("c", 3030_000),
    listed("d", 4000_000, { outcome: "quiet", output: null }),
    listed("e", 4100_000, { result: "list" }),
    listed("f", 4200_000, { outcome: "running", endedAt: null }),
  ]);
  const kinds = entries
    .filter((entry) => entry.kind !== "time")
    .map((entry) =>
      entry.kind === "routine" ? `routine:${entry.run?.id ?? "stored"}` : entry.kind,
    );
  assert.deepEqual(kinds, [
    "user",
    "turn",
    "routine:a",
    "routine:stored",
    "user",
    "turn",
    "routine:c",
  ]);
  // Before the history arrives a chat holds no run, which would otherwise be all it shows.
  assert.deepEqual(timeline(initialChatState, [listed("a", 1005_000)]), []);
});

test("a file restore lands where it was made, once the chat's history arrived", () => {
  const restore = {
    id: "r1",
    checkpoint: "abc1234",
    checkpointAt: 1_000_000,
    file: null,
    by: "Ada",
    at: 1_500_000,
  };
  const entries = timeline(
    withItems([user("1", 1000), reply("2", 1010), user("3", 2000)]),
    [],
    [restore],
  );
  assert.deepEqual(
    entries.filter((entry) => entry.kind !== "time").map((entry) => entry.kind),
    ["user", "turn", "restore", "user"],
  );
  assert.deepEqual(timeline(initialChatState, [], [restore]), []);
});

test("a teammate's message is that Bot's, and only the reply right after it answers the teammate", () => {
  const entries = timeline(
    withItems([
      {
        kind: "message",
        id: "1",
        rowId: 1,
        role: "user",
        text: "Numbers are in",
        at: 1000,
        via: "teammate",
        teammate: "iris",
      },
      step("s1", 1001),
      reply("2", 1002, "Thanks, Iris"),
      user("3", 1003, "What did Iris say?"),
      reply("4", 1004, "The numbers are in"),
    ]),
  );
  assert.deepEqual(
    entries.map((entry) => entry.kind),
    ["time", "teammate", "turn", "user", "turn"],
  );
  assert.deepEqual(
    entries.flatMap((entry) => (entry.kind === "turn" ? [entry.to] : [])),
    ["iris", undefined],
  );
});

test("a board notification is an event naming its tasks, not a person's message", () => {
  const entries = timeline(
    withItems([
      {
        kind: "message",
        id: "1",
        rowId: 1,
        role: "user",
        text: "* @ada Kanban t_1 done",
        at: 1000,
        via: "board",
        board: [{ kind: "done", card: "t_1", bot: "ada" }],
      },
      reply("2", 1001, "Ada finished it"),
    ]),
  );
  assert.deepEqual(
    entries.map((entry) => entry.kind),
    ["time", "wake", "turn"],
  );
  const wake = entries[1];
  assert.ok(wake?.kind === "wake");
  assert.equal(wake.origin, "board");
  assert.deepEqual(wake.board, [{ kind: "done", card: "t_1", bot: "ada" }]);
});

test("a turn's plan merges its todo steps by item id", () => {
  const entries = timeline(
    withItems([
      user("1", 1000),
      step("s1", 1001, {
        tool: "todo_list",
        plan: [
          { id: "1", text: "A", status: "in_progress" },
          { id: "2", text: "B", status: "pending" },
        ],
      }),
      step("s2", 1002, { tool: "todo_list", plan: [{ id: "1", text: "A", status: "completed" }] }),
      reply("2", 1003),
    ]),
  );
  const turn = entries.find((entry) => entry.kind === "turn");
  assert.ok(turn?.kind === "turn");
  assert.deepEqual(
    turn.plan?.map((item) => item.status),
    ["completed", "pending"],
  );
});

test("pending messages and the live turn come last, and a live turn always shows work", () => {
  let state = withItems([user("1", 1000), reply("2", 1001)]);
  state = chatReducer(state, { type: "sent", id: "p", text: "next", at: 2_000_000 });
  state = chatReducer(state, {
    type: "event",
    event: { type: "turn.start", at: 2_000_100 },
    at: 2_000_100,
  });
  const entries = timeline(state);
  const tail = entries.slice(-2);
  assert.equal(tail[0]?.kind === "user" && tail[0].pending, "sending");
  const live = tail[1];
  assert.ok(live?.kind === "turn" && live.live);
  assert.equal(live.groups[0]?.kind === "work" && live.groups[0].live, true);
  assert.equal(lastUserRow(entries), 1, "only a stored message can be edited");
});

test("a stored row is found in its message or in the reply it is a paragraph of", () => {
  const entries = timeline(withItems([user("1", 0), reply("2", 1), user("3", 2), reply("4", 3)]));
  assert.equal(entries[entryOfRow(entries, 3)]?.kind, "user");
  assert.equal(entries[entryOfRow(entries, 4)]?.kind, "turn");
  assert.equal(entryOfRow(entries, 99), -1, "a row the loaded pages do not hold");
});

test("an ask that arrived before its turn is drawn in the turn; with no turn it is loose", async () => {
  const { looseAsks } = await import("./timeline.ts");
  const ask = {
    kind: "approval" as const,
    id: "prompt:1",
    choices: ["once" as const, "deny" as const],
    target: "command" as const,
    command: "rm -rf build",
  };
  let state = chatReducer(initialChatState, {
    type: "event",
    event: { type: "ask.open", ask },
    at: 1,
  });
  assert.deepEqual(
    looseAsks(state).map((each) => each.id),
    ["prompt:1"],
  );
  state = chatReducer(state, { type: "event", event: { type: "turn.start", at: 2 }, at: 2 });
  const live = timeline(state).at(-1);
  assert.ok(live?.kind === "turn");
  assert.ok(live.groups.some((group) => group.kind === "ask" && group.open));
  assert.equal(looseAsks(state).length, 0);
});

test("a reply's files ride on its paragraph; a routine, task or setup made shows right after its step", () => {
  const sheet = { kind: "file" as const, name: "sales.csv", path: "/w/sales.csv", size: 8 };
  const entries = timeline(
    withItems([
      user("1", 1000),
      step("1b", 1000, {
        tool: "set_up_bot",
        args: { name: "Scout", title: "Watches the news", instructions: "You are Scout." },
      }),
      step("2", 1001, {
        tool: "cronjob_manage",
        args: { action: "create", name: "Morning report", schedule: "0 9 * * *" },
      }),
      step("3", 1002, { tool: "kanban_create", args: { title: "Call the bank" } }),
      step("4", 1003, { tool: "cronjob_manage", args: { action: "list" } }),
      step("5", 1004, { tool: "kanban_create", ok: false, args: { title: "Failed" } }),
      {
        kind: "message",
        id: "6",
        rowId: 6,
        role: "assistant",
        text: "Here is the sheet.",
        at: 1005,
        files: [sheet],
      },
    ]),
  );
  const turn = entries.at(-1);
  assert.ok(turn?.kind === "turn");
  assert.deepEqual(
    turn.groups.map((group) =>
      group.kind === "event" ? `${group.event}:${group.title}` : group.kind,
    ),
    [
      "work",
      "setup:Scout",
      "work",
      "routine:Morning report",
      "work",
      "task:Call the bank",
      "work",
      "text",
    ],
  );
  const text = turn.groups.at(-1);
  assert.deepEqual(text?.kind === "text" && text.files, [sheet]);
});

test("while a reply streams, its MEDIA line is not shown as words", () => {
  let state = withItems([user("1", 1000)]);
  state = chatReducer(state, {
    type: "event",
    event: { type: "turn.start", at: 2_000 },
    at: 2_000,
  });
  state = chatReducer(state, {
    type: "event",
    event: { type: "text", text: "Here is the chart.\n\nMEDIA:/tmp/q3.png\n\nAsk for more." },
    at: 2_001,
  });
  const turn = timeline(state).at(-1);
  assert.ok(turn?.kind === "turn");
  const text = turn.groups.find((group) => group.kind === "text");
  assert.equal(text?.kind === "text" && text.text, "Here is the chart.\n\nAsk for more.");
});

test("a reply the stored history takes over keeps the files and risk marks of its live steps", () => {
  const at = 2_000_000;
  const changes = { files: [{ path: "notes.md", added: 2, removed: 1 }], more: false };
  let state = chatReducer(withItems([]), { type: "sent", id: "p", text: "tidy", at });
  for (const event of [
    { type: "turn.start", at },
    { type: "step.start", id: "call_1", tool: "write_file", at, args: {} },
    { type: "step.end", id: "call_1", ok: true, changes },
    { type: "step.start", id: "call_2", tool: "web_extract", at, args: {} },
    { type: "step.end", id: "call_2", ok: true },
    { type: "step.risk", id: "call_2" },
    { type: "step.risk", id: "unknown" },
    { type: "turn.end", status: "complete", text: "Done", assistantRowId: 4 },
  ] satisfies ChatEvent[])
    state = chatReducer(state, { type: "event", event, at });
  const held = chatReducer(state, {
    type: "history",
    items: [
      user("2", 2000, "tidy"),
      step("call_1", 2001, { tool: "write_file" }),
      step("call_2", 2001, { tool: "web_extract" }),
      reply("4", 2002, "Done"),
    ],
    cursor: null,
  });
  const steps = timeline(held)
    .findLast((entry) => entry.kind === "turn")
    ?.groups.flatMap((group) => (group.kind === "work" ? group.steps : []));
  const kept = (id: string) => steps?.find((each) => each.id === id);
  assert.deepEqual([kept("call_1")?.changes, kept("call_1")?.risky], [changes, undefined]);
  assert.deepEqual([kept("call_2")?.changes, kept("call_2")?.risky], [undefined, true]);
});

test("a reply the stored history takes over keeps the keys it was drawn with", () => {
  const at = 2_000_000;
  const events = (state: ChatState, list: ChatEvent[]) =>
    list.reduce((s, event) => chatReducer(s, { type: "event", event, at }), state);
  const turnOf = (state: ChatState) => timeline(state).findLast((entry) => entry.kind === "turn");
  const keys = (state: ChatState) => {
    const turn = turnOf(state);
    return turn ? [turn.id, ...turn.groups.map((group) => `${group.kind}:${group.id}`)] : [];
  };

  let state = chatReducer(withItems([user("1", 1000)]), {
    type: "sent",
    id: "p",
    text: "tidy",
    at,
  });
  state = events(state, [
    { type: "turn.start", at },
    { type: "step.start", id: "t1", tool: "read_file", at, args: {} },
    { type: "step.end", id: "t1", ok: true, seconds: 1 },
    { type: "text", text: "Here is what I found." },
    { type: "turn.end", status: "complete", text: "", assistantRowId: 4 },
  ]);
  const drawn = keys(state);
  assert.deepEqual(
    drawn.slice(1).map((key) => key.split(":")[0]),
    ["work", "text"],
  );

  const stored = [user("1", 1000), user("2", 2000, "tidy"), step("s1", 2001)];
  const held = chatReducer(state, {
    type: "history",
    items: [...stored, reply("4", 2002, "Here is what I found.")],
    cursor: null,
  });
  assert.equal(held.settled, null);
  assert.deepEqual(keys(held), drawn, "the stored turn is drawn under the live keys");
  const text = turnOf(held)?.groups.find((group) => group.kind === "text");
  assert.equal(text?.kind === "text" && text.rowId, 4, "its content is the stored reply's");

  const reloaded = chatReducer(held, {
    type: "history",
    items: [...stored, reply("4", 2002, "Here is what I found."), user("5", 3000)],
    cursor: null,
  });
  assert.deepEqual(keys(reloaded).slice(0, 3), drawn, "a later reload keeps them");

  // A step only the history holds takes its stored key; the reply keeps the one it was drawn with.
  const plain = events(chatReducer(withItems([]), { type: "sent", id: "q", text: "hi", at }), [
    { type: "turn.start", at },
    { type: "text", text: "Done" },
    { type: "turn.end", status: "complete", text: "", assistantRowId: 9 },
  ]);
  const before = turnOf(plain);
  const after = turnOf(
    chatReducer(plain, {
      type: "history",
      items: [user("8", 2000, "hi"), step("s9", 2001), reply("9", 2002, "Done")],
      cursor: null,
    }),
  );
  assert.equal(after?.id, before?.id);
  assert.deepEqual(
    after?.groups.map((group) => group.id),
    ["work-s9", before?.groups[0]?.id],
  );
});

test("a reply keeps its keys when a page's button starts the next turn, which the history joins to it", () => {
  const events = (state: ChatState, list: ChatEvent[], at: number) =>
    list.reduce((s, event) => chatReducer(s, { type: "event", event, at }), state);
  const turn = (at: number, text: string, assistantRowId?: number): ChatEvent[] => [
    { type: "turn.start", at },
    { type: "text", text },
    { type: "turn.end", status: "complete", text: "", assistantRowId },
  ];
  const history = (state: ChatState, items: HistoryItem[]) =>
    chatReducer(state, { type: "history", items, cursor: null });
  const turns = (state: ChatState) =>
    timeline(state).flatMap((entry) =>
      entry.kind === "turn" ? [[entry.id, ...entry.groups.map((group) => group.id)]] : [],
    );

  const asked = user("1", 1000);
  const page = reply("2", 1001, '::preview{file="card.html"}');
  const first = history(events(withItems([asked]), turn(1_000_500, "The page", 2), 1_001_000), [
    asked,
    page,
  ]);
  const [drawn = []] = turns(first);
  assert.equal(drawn.length, 2);

  // The button's prompt is stored unseen, so the history reads both replies as one turn.
  const answer = reply("4", 2001, "Updated");
  const live = events(first, turn(2_000_000, "Updated", 4), 2_001_000);
  const [, second = []] = turns(live);
  assert.deepEqual(turns(history(live, [asked, page, answer])), [[...drawn, second[1]]]);

  // Pressed within a second of the page: it stays while the next turn runs, and with no row named
  // the new turn still takes its own.
  const running = events(first, [{ type: "turn.start", at: 1_001_500 }], 1_001_500);
  assert.deepEqual(turns(running)[0], drawn, "the page stays while the next turn runs");
  const quick = history(events(first, turn(1_001_500, "Updated"), 1_001_900), [
    asked,
    page,
    reply("4", 1002, "Updated"),
  ]);
  assert.deepEqual(turns(quick)[0]?.slice(0, 2), drawn);
  assert.equal(turns(quick)[0]?.length, 3);

  // The next turn ends before any history came: both replies stay, and then keep their keys.
  const unread = events(
    events(withItems([asked]), turn(1_000_500, "The page", 2), 1_001_000),
    turn(2_000_000, "Updated", 4),
    2_001_000,
  );
  assert.deepEqual(turns(unread), [drawn, second]);
  assert.deepEqual(turns(history(unread, [asked, page])), [drawn, second]);
  const read = history(unread, [asked, page, answer]);
  assert.deepEqual(turns(read), [[...drawn, second[1]]]);
  assert.deepEqual([read.settled, read.earlier], [null, []]);
  // A turn the history passed over, such as one that failed, was never stored and goes.
  const passed = history(unread, [asked, answer]);
  assert.deepEqual([passed.settled, passed.earlier], [null, []]);

  // A chat opened after the page was drawn knows it by its stored keys, which it keeps too.
  const opened = withItems([asked, page]);
  const [stored = []] = turns(opened);
  const later = history(events(opened, turn(2_000_000, "Updated", 4), 2_001_000), [
    asked,
    page,
    answer,
  ]);
  assert.deepEqual(turns(later)[0]?.slice(0, 2), stored);
});

test("a chat opened mid-turn draws the steps Hermes already stored once, in the live turn", () => {
  const at = 2_000_000;
  const events = (state: ChatState, list: ChatEvent[]) =>
    list.reduce((s, event) => chatReducer(s, { type: "event", event, at }), state);
  const opened = events(
    withItems([user("1", 1000), user("2", 1999.8, "tidy"), step("s1", 2000.5)]),
    [
      { type: "turn.start", at: 2_000_000 },
      { type: "step.start", id: "s1", tool: "read_file", at: 2_000_400, args: {} },
      { type: "step.end", id: "s1", ok: true, seconds: 1 },
    ],
  );
  const turns = (state: ChatState) => timeline(state).filter((entry) => entry.kind === "turn");
  assert.equal(turns(opened).length, 1, "the stored step is not a second turn");
  assert.equal(turns(opened)[0]?.live, true);

  const ended = events(opened, [
    { type: "text", text: "Done" },
    { type: "turn.end", status: "complete", text: "" },
  ]);
  assert.equal(turns(ended).length, 1, "nor once the turn ended, before the history holds it");
  const held = chatReducer(ended, {
    type: "history",
    items: [
      user("1", 1000),
      user("2", 1999.8, "tidy"),
      step("s1", 2000.5),
      reply("3", 2001, "Done"),
    ],
    cursor: null,
  });
  assert.equal(held.settled, null);
  assert.equal(turns(held).length, 1, "the stored turn takes over");
  assert.equal(turns(held)[0]?.live, false);
});

test("a reply that just ended stays under the message it answers until the history holds both", () => {
  const at = 2_000_000;
  let state = chatReducer(withItems([]), { type: "sent", id: "p", text: "tidy", at });
  for (const event of [
    { type: "turn.start", at: at + 100 },
    { type: "text", text: "Done" },
    { type: "turn.end", status: "complete", text: "", assistantRowId: 4 },
  ] satisfies ChatEvent[])
    state = chatReducer(state, { type: "event", event, at: at + 200 });
  state = chatReducer(state, { type: "sent", id: "q", text: "and then", at: at + 300 });
  assert.deepEqual(
    timeline(state).map((entry) => (entry.kind === "user" ? entry.text : entry.kind)),
    ["time", "tidy", "turn", "and then"],
  );
});

test("a held send shows as its draft where the Bot tried it; a refused call without one does not", () => {
  const entries = timeline(
    withItems([
      user("1", 1000),
      step("s1", 1001, {
        tool: "a2a_call",
        args: { agent: "acme", message: "Our quote is $1,200." },
        ok: false,
        decision: "d7",
      }),
      step("s2", 1002, { tool: "a2a_call", args: { agent: "acme" }, ok: false }),
      reply("2", 1003, "The quote waits for you."),
    ]),
  );
  const turn = entries.find((entry) => entry.kind === "turn");
  assert.ok(turn?.kind === "turn");
  const cards = turn.groups.filter((group) => group.kind === "event");
  assert.deepEqual(
    cards.map((card) => ({ ...card })),
    [{ kind: "event", id: "event-s1", event: "draft", title: null, decision: "d7" }],
  );
});

test("a request to have the computer taken over shows as its card where the Bot asked; a refused one as a step", () => {
  const entries = timeline(
    withItems([
      user("1", 1000),
      step("s1", 1001, {
        tool: "ask_to_take_over",
        args: { step: "Sign in to the notes site" },
        decision: "d9",
      }),
      step("s2", 1002, { tool: "ask_to_take_over", args: { step: "Sign in" }, ok: false }),
      reply("3", 1003, "I asked you to sign in."),
    ]),
  );
  const turn = entries.find((entry) => entry.kind === "turn");
  assert.ok(turn?.kind === "turn");
  const cards = turn.groups.filter((group) => group.kind === "event");
  assert.deepEqual(
    cards.map((card) => ({ ...card })),
    [
      {
        kind: "event",
        id: "event-s1",
        event: "takeover",
        title: "Sign in to the notes site",
        decision: "d9",
      },
    ],
  );
});

test("an escalation shows as its decision where the Bot raised it, and a delivered answer as an event", () => {
  const entries = timeline(
    withItems([
      user("1", 1000),
      step("s1", 1001, { tool: "escalate", args: { title: "Renew the plan?" }, decision: "d1" }),
      reply("2", 1002, "Waiting for you on the plan."),
      {
        kind: "message",
        id: "3",
        rowId: 3,
        role: "user",
        text: "Deniz answered your escalation",
        at: 1003,
        via: "decision",
        decision: "d1",
      },
      reply("4", 1004, "Renewing now."),
    ]),
  );
  assert.deepEqual(
    entries.map((entry) => entry.kind),
    ["time", "user", "turn", "wake", "turn"],
  );
  const raised = entries[2];
  assert.ok(raised?.kind === "turn");
  const card = raised.groups.find((group) => group.kind === "event");
  assert.deepEqual(card && { ...card }, {
    kind: "event",
    id: "event-s1",
    event: "escalation",
    title: "Renew the plan?",
    decision: "d1",
  });
  const made = entries[3];
  assert.ok(made?.kind === "wake");
  assert.deepEqual([made.origin, made.decision], ["decision", "d1"]);
});

test("a request for a secret shows as its card where the Bot asked, and a person's answer as an event", () => {
  const entries = timeline(
    withItems([
      user("1", 1000),
      step("call-1", 1001, { tool: "request_secret", args: { reason: "To read your notes" } }),
      reply("2", 1002, "A card asks for the key."),
      {
        kind: "message",
        id: "3",
        rowId: 3,
        role: "user",
        text: "",
        at: 1003,
        via: "secret",
        author: { name: "Deniz", id: "person:u1" },
        secret: { call: "call-1", outcome: "done", labels: ["Notes key"] },
      },
      reply("4", 1004, "Reading them now."),
    ]),
  );
  assert.deepEqual(
    entries.map((entry) => entry.kind),
    ["time", "user", "turn", "wake", "turn"],
  );
  const asked = entries[2];
  assert.ok(asked?.kind === "turn");
  const card = asked.groups.find((group) => group.kind === "event");
  assert.deepEqual(card && [card.event, card.call], ["secret", "call-1"]);
  const given = entries[3];
  assert.ok(given?.kind === "wake");
  assert.deepEqual(
    [given.origin, given.by?.name, given.secret],
    ["secret", "Deniz", { call: "call-1", outcome: "done", labels: ["Notes key"] }],
  );
});

test("a request for a scan shows as its card where the Bot asked, and how the link ended as an event", () => {
  const linked = {
    call: "call-1",
    app: "whatsapp" as const,
    outcome: "done" as const,
    account: { name: "Ada", phone: "905551112233" },
    username: null,
    failure: null,
  };
  const entries = timeline(
    withItems([
      user("1", 1000),
      step("call-1", 1001, { tool: "request_scan", args: { reason: "To answer on WhatsApp" } }),
      reply("2", 1002, "A card shows the code."),
      {
        kind: "message",
        id: "3",
        rowId: 3,
        role: "user",
        text: "",
        at: 1003,
        via: "scan",
        author: { name: "Deniz", id: "person:u1" },
        scan: linked,
      },
    ]),
  );
  assert.deepEqual(
    entries.map((entry) => entry.kind),
    ["time", "user", "turn", "wake"],
  );
  const asked = entries[2];
  assert.ok(asked?.kind === "turn");
  const card = asked.groups.find((group) => group.kind === "event");
  assert.deepEqual(card && [card.event, card.title, card.call], [
    "scan",
    "To answer on WhatsApp",
    "call-1",
  ]);
  const ended = entries[3];
  assert.ok(ended?.kind === "wake");
  assert.deepEqual([ended.origin, ended.by?.name, ended.scan], ["scan", "Deniz", linked]);
});

test("offered settings show as their card where the Bot offered them, and the answer as an event", () => {
  const offer = {
    call: "call-1",
    outcome: "applied" as const,
    choices: [{ setting: "advice" as const, value: "always" as const }],
  };
  const entries = timeline(
    withItems([
      user("1", 1000),
      step("call-1", 1001, { tool: "offer_settings", args: { reason: "They suit you" } }),
      reply("2", 1002, "Have a look."),
      {
        kind: "message",
        id: "3",
        rowId: 3,
        role: "user",
        text: "",
        at: 1003,
        via: "settings",
        author: { name: "Deniz", id: "person:u1" },
        offer,
      },
    ]),
  );
  const asked = entries[2];
  assert.ok(asked?.kind === "turn");
  const card = asked.groups.find((group) => group.kind === "event");
  assert.deepEqual(card && [card.event, card.call], ["settings", "call-1"]);
  const answered = entries[3];
  assert.ok(answered?.kind === "wake");
  assert.deepEqual(
    [answered.origin, answered.by?.name, answered.offer],
    ["settings", "Deniz", offer],
  );
});

test("what the review learned shows after the reply it followed, without a time header", () => {
  const day = new Date(2026, 10, 2, 10, 0).getTime() / 1000;
  let state = withItems([user("1", day), reply("2", day + 10), user("3", day + 3 * HOUR)]);
  state = chatReducer(state, {
    type: "event",
    event: { type: "learned", text: "Memory updated" },
    at: (day + 2 * HOUR) * 1000,
  });
  const entries = timeline(state);
  assert.deepEqual(
    entries.map((entry) => entry.kind),
    ["time", "user", "turn", "learned", "time", "user"],
  );
  assert.equal(entries.find((entry) => entry.kind === "learned")?.id.startsWith("learned-"), true);
});

const ROCKET = String.fromCodePoint(0x1f680);
const HEART = String.fromCodePoint(0x2764, 0xfe0f);
const reacted = (
  rowId: number,
  role: string | undefined,
  emoji: string,
  author: string,
): ChatEvent => ({
  type: "reaction",
  rowId,
  ...(role ? { role } : {}),
  reactions: [{ emoji, author }],
});

test("the Bot's reaction shows on the message its turn answers before the history holds it", () => {
  const live: ChatAction[] = [
    { type: "sent", id: "c1", text: "We shipped it", at: 1_000 },
    { type: "event", event: { type: "turn.start", at: 1_500 }, at: 1_500 },
    { type: "event", event: reacted(7, "user", ROCKET, "agent"), at: 2_000 },
  ];
  const s = live.reduce(chatReducer, initialChatState);
  const message = timeline(s).find((entry) => entry.kind === "user");
  assert.equal(message?.kind === "user" && message.pending, "sending", "still on its way");
  assert.deepEqual(message?.kind === "user" && message.reactions, [
    { emoji: ROCKET, author: "agent" },
  ]);

  // A read begun before the reaction may not hold it; one begun after does.
  const early = chatReducer(s, {
    type: "history",
    items: [user("7", 1, "We shipped it")],
    cursor: null,
    readAt: 1_900,
  });
  const kept = timeline(early).find((entry) => entry.kind === "user");
  assert.deepEqual(kept?.kind === "user" && kept.reactions, [{ emoji: ROCKET, author: "agent" }]);
  const late = chatReducer(early, {
    type: "history",
    items: [user("7", 1, "We shipped it")],
    cursor: null,
    readAt: 2_100,
  });
  assert.deepEqual(late.reactions, {}, "the history read after it is the truth now");
});

test("a reaction on a stored reply replaces the history's, and the person's own waits for the server", () => {
  const stored = chatReducer(initialChatState, {
    type: "history",
    items: [
      user("1", 1),
      {
        kind: "message",
        id: "2",
        rowId: 2,
        role: "assistant",
        text: "ok",
        at: 2,
        reactions: [{ emoji: ROCKET, author: "agent" }],
      },
    ],
    cursor: null,
    readAt: 0,
  });
  const given = chatReducer(stored, {
    type: "reactions",
    rowId: 2,
    heard: {
      reactions: [
        { emoji: ROCKET, author: "agent" },
        { emoji: HEART, author: "user" },
      ],
      at: Number.POSITIVE_INFINITY,
    },
  });
  const text = (state: ChatState) => {
    const turn = timeline(state).find((entry) => entry.kind === "turn");
    return turn?.kind === "turn" ? turn.groups.find((group) => group.kind === "text") : undefined;
  };
  assert.deepEqual(text(given)?.kind === "text" && text(given)?.reactions?.map((r) => r.author), [
    "agent",
    "user",
  ]);
  // A read that began before the server answered does not take the person's reaction away.
  const read = chatReducer(given, {
    type: "history",
    items: stored.items,
    cursor: null,
    readAt: 5_000,
  });
  assert.equal(read.reactions[2]?.reactions.length, 2);
  // Another app's reaction comes as an event without a role and replaces the row's.
  const echoed = chatReducer(read, {
    type: "event",
    event: reacted(2, undefined, HEART, "user"),
    at: 6_000,
  });
  assert.deepEqual(echoed.reactions[2]?.reactions, [{ emoji: HEART, author: "user" }]);
  // A refused change with nothing heard before goes back to what the history read.
  const refused = chatReducer(given, { type: "reactions", rowId: 2, heard: null });
  assert.deepEqual(text(refused)?.kind === "text" && text(refused)?.reactions, [
    { emoji: ROCKET, author: "agent" },
  ]);
});

test("a reaction on the reply's row reaches the turn that just ended", () => {
  const s: ChatAction[] = [
    { type: "event", event: { type: "turn.start", at: 1_000 }, at: 1_000 },
    { type: "event", event: { type: "text", text: "Done." }, at: 1_100 },
    {
      type: "event",
      event: { type: "turn.end", status: "complete", text: "", assistantRowId: 9 },
      at: 1_200,
    },
    { type: "event", event: reacted(9, undefined, HEART, "user"), at: 1_300 },
  ];
  const state = s.reduce(chatReducer, initialChatState);
  const turn = timeline(state).find((entry) => entry.kind === "turn");
  const text = turn?.kind === "turn" ? turn.groups.find((g) => g.kind === "text") : undefined;
  assert.equal(text?.kind === "text" && text.rowId, 9);
  assert.deepEqual(text?.kind === "text" && text.reactions, [{ emoji: HEART, author: "user" }]);
});

test("the failure a chat ends with is its card, and an earlier one stays in the thread", () => {
  const failed = (id: string, at: number, error: string): HistoryItem => ({
    kind: "message",
    id,
    rowId: Number(id),
    role: "assistant",
    text: "",
    at,
    via: "failed",
    failed: { error },
  });
  const state = withItems([
    user("1", 1000),
    failed("2", 1001, "first"),
    user("3", 1002, "again"),
    step("s1", 1003),
    failed("4", 1004, "second"),
  ]);
  const { entries, failure } = splitFailure(state, timeline(state));
  assert.deepEqual(
    entries.map((entry) => entry.kind),
    ["time", "user", "failed", "user", "turn"],
  );
  assert.equal(failure?.error, "second");
  assert.equal(failure?.asked?.text, "again");
  const answered = withItems([
    user("1", 1000),
    failed("2", 1001, "x"),
    user("3", 1002),
    reply("4", 1003),
  ]);
  assert.equal(splitFailure(answered, timeline(answered)).failure, null);
});

test("a reply that went on and stopped again still offers the message it answers, and shows once that it went on", () => {
  const wake: HistoryItem = {
    kind: "message",
    id: "3",
    rowId: 3,
    role: "user",
    text: "",
    at: 1002,
    via: "carry",
  };
  const cut = (id: string, at: number): HistoryItem => ({
    kind: "message",
    id,
    rowId: Number(id),
    role: "assistant",
    text: "",
    at,
    via: "failed",
    failed: {},
  });
  const state = withItems([user("1", 1000, "the report"), cut("2", 1001), wake, cut("4", 1003)]);
  const { failure } = splitFailure(state, timeline(state));
  assert.equal(failure?.asked?.text, "the report");

  const origin = "carry" as const;
  const waits = { id: "c1", reason: "limit" as const, by: "person:user-1" };
  const writing = [
    { type: "carry" as const, carry: { ...waits, state: "running" as const } },
    { type: "turn.start" as const, at: 1_002_000 },
  ].reduce<ChatState>(
    (from, event) => chatReducer(from, { type: "event", event, at: 1_002_000 }),
    withItems([user("1", 1000, "the report"), cut("2", 1001)]),
  );
  assert.equal(writing.turn?.origin, origin);
  const wakes = (from: ChatState) =>
    timeline(from).filter((entry) => entry.kind === "wake" && entry.origin === origin).length;
  assert.equal(wakes(writing), 1);
  const items = [user("1", 1000, "the report"), cut("2", 1001), wake];
  assert.equal(wakes(chatReducer(writing, { type: "history", items, cursor: null })), 1);
});

test("a mail that came in shows with the person's own words before the Bot's reply", () => {
  const mail = { id: "m1", subject: "Offer", by: "Deniz", words: "Compare it.", files: [] };
  const state = withItems([
    { kind: "message", id: "1", rowId: 1, role: "user", text: "", at: 1000, via: "mail", mail },
    { kind: "message", id: "2", rowId: 2, role: "assistant", text: "It is dearer.", at: 1001 },
  ]);
  const shown = timeline(state).filter(({ kind }) => kind !== "time");
  assert.deepEqual(
    shown.map(({ kind }) => kind),
    ["wake", "turn"],
  );
  const [came] = shown;
  assert.ok(came?.kind === "wake");
  assert.deepEqual([came.origin, came.mail], ["mail", mail]);
});

test("a wait that ended shows as an event before the reply it began", () => {
  const wait = { id: "w1", outcome: "deadline" as const, label: "Bora's list" };
  const state = withItems([
    { kind: "message", id: "1", rowId: 1, role: "user", text: "", at: 1000, via: "wait", wait },
    reply("2", 1001),
  ]);
  const [first, second] = timeline(state).filter(({ kind }) => kind !== "time");
  assert.ok(first?.kind === "wake");
  assert.deepEqual([first.origin, first.wait, second?.kind], ["wait", wait, "turn"]);
});

test("a failed turn no message began offers no message to send again", () => {
  const state = withItems([
    user("1", 1000, "old"),
    reply("2", 1001),
    { kind: "message", id: "3", rowId: 3, role: "user", text: "", at: 1002, via: "helpers" },
    {
      kind: "message",
      id: "4",
      rowId: 4,
      role: "assistant",
      text: "",
      at: 1003,
      via: "failed",
      failed: {},
    },
  ]);
  const { failure } = splitFailure(state, timeline(state));
  assert.ok(failure);
  assert.equal(failure.asked, undefined);
});

test("a reply stopped before it had words is a line in the thread, told of once", () => {
  const items: HistoryItem[] = [
    user("1", 1000),
    { kind: "message", id: "2", rowId: 2, role: "assistant", text: "", at: 1001, via: "stopped" },
  ];
  const entries = timeline(withItems(items));
  assert.deepEqual(
    entries.map((entry) => entry.kind),
    ["time", "user", "stopped"],
  );
  const now = { ended: { status: "interrupted" as const, at: 1 }, turn: null };
  assert.equal(tellsStop(now, entries), false);
  assert.equal(tellsStop(now, entries.slice(0, 2)), true, "until the history holds it");
});

test("a reply a backup model writes names it live, once ended and in a history that does not yet", () => {
  const backup = { model: "gpt-6", usual: "claude-opus-5" };
  const hear = (state: ChatState, event: ChatEvent) =>
    chatReducer(state, { type: "event", event, at: 1_002_000 });
  const turnOf = (state: ChatState) => timeline(state).findLast((entry) => entry.kind === "turn");
  let state = withItems([user("1", 1000)]);
  state = hear(state, { type: "turn.start", at: 1_001_000 });
  state = hear(state, { type: "backup", ...backup });
  state = hear(state, { type: "text", text: "ok" });
  assert.deepEqual(turnOf(state)?.backup, backup);
  state = hear(state, {
    type: "turn.end",
    status: "complete",
    text: "ok",
    assistantRowId: 2,
    backup,
  });
  assert.deepEqual(turnOf(state)?.backup, backup);
  state = chatReducer(state, {
    type: "history",
    items: [user("1", 1000), reply("2", 1002)],
    cursor: null,
  });
  assert.deepEqual(turnOf(state)?.backup, backup);
});

test("a stored reply names its backup model, and one of the Bot's own model none", () => {
  const written: HistoryItem = {
    kind: "message",
    id: "2",
    rowId: 2,
    role: "assistant",
    text: "ok",
    at: 1001,
    backup: { model: "gpt-6", usual: "claude-opus-5" },
  };
  const turns = timeline(
    withItems([user("1", 1000), written, user("3", 1002), reply("4", 1003)]),
  ).filter((entry) => entry.kind === "turn");
  assert.deepEqual(
    turns.map((entry) => entry.backup?.model),
    ["gpt-6", undefined],
  );
});
