import assert from "node:assert/strict";
import { test } from "node:test";

import type { ChatEvent } from "@novogent/api/schemas/chat";

import { chatReducer, initialChatState, type ChatState, type Helper } from "../chat.ts";
import { helperNote, helperRef, helperSeconds, helperTree } from "./helpers.ts";
import { timeline } from "./timeline.ts";

const helper = (id: string, more: Partial<Helper> = {}): Helper => ({
  id,
  goal: id,
  index: 0,
  count: 1,
  status: "running",
  turnAt: 0,
  ...more,
});

test("helpers stand under the one that sent them, and one without a known sender at the top", () => {
  const tree = helperTree([
    helper("c", { parent: "b" }),
    helper("b", { index: 1 }),
    helper("a"),
    helper("d", { parent: "gone", batch: "2" }),
    helper("e", { parent: "e", batch: "2", index: 1 }),
  ]);
  assert.deepEqual(
    tree.map(({ helper: { id }, children }) => [id, children.map((each) => each.helper.id)]),
    [
      ["a", []],
      ["b", ["c"]],
      ["d", []],
      ["e", []],
    ],
  );
});

test("a helper that waits for a limit to end keeps no chat busy, and a stopped turn leaves it", () => {
  const helperEvent = { type: "helper", id: "h", goal: "a", index: 0, count: 1 } as const;
  const run = (state: typeof initialChatState, event: ChatEvent, at: number) =>
    chatReducer(state, { type: "event", at, event });
  let state = run(initialChatState, { type: "turn.start", at: 1 }, 1);
  state = run(state, { ...helperEvent, status: "queued", resumes: 9 }, 2);
  state = run(state, { type: "turn.end", status: "interrupted", text: "" }, 3);
  assert.deepEqual([state.helpers.h?.status, state.helpers.h?.resumes], ["queued", 9]);
  assert.notEqual(state.state, "working");
  state = run(state, { ...helperEvent, status: "running" }, 10);
  assert.equal(state.helpers.h?.resumes, undefined);
  assert.equal(state.state, "working");
});

test("a stored report leads to its helper's steps by batch and place, and an old one to none", () => {
  const read = (report: { batch?: string; index?: number }) => {
    const state = chatReducer(initialChatState, {
      type: "history",
      items: [
        {
          kind: "message",
          id: "m",
          rowId: 1,
          role: "user",
          text: "",
          at: 1,
          via: "helpers",
          helpers: [{ goal: "a", status: "done", ...report }],
        },
      ],
      cursor: null,
    });
    const wake = timeline(state).find((entry) => entry.kind === "wake");
    const [back] = wake?.helpers ?? [];
    return back ? helperRef(back) : undefined;
  };
  assert.deepEqual(read({ batch: "deleg_1", index: 2 }), { batch: "deleg_1", index: 2 });
  assert.equal(read({}), null);
  assert.deepEqual(helperRef(helper("sa-1")), { id: "sa-1" });
});

test("words a helper took are done with once it ends, unless it never read them", () => {
  const taken = { text: "", outcome: "taken" } as const;
  assert.deepEqual(helperNote(helper("a"), taken), taken);
  const done = helper("a", { status: "done" });
  assert.deepEqual(helperNote(done, taken), { text: "", outcome: null });
  assert.deepEqual(helperNote({ ...done, unread: "Only two" }, taken), {
    text: "Only two",
    outcome: "late",
  });
  assert.deepEqual(helperNote(done, { text: "Half a line", outcome: null }), {
    text: "Half a line",
    outcome: "late",
  });
});

test("a helper's time runs from its start and stands still once it is back", () => {
  assert.equal(helperSeconds(helper("a", { since: 1000 }), 4000), 3);
  assert.equal(helperSeconds(helper("a"), 4000), undefined);
  assert.equal(helperSeconds(helper("a", { since: 1000, status: "done", seconds: 2 }), 9000), 2);
});

test("the turn that opens when helpers return keeps what they brought; the others stay out", () => {
  const send = (state: ChatState, id: string, batch: string, status: Helper["status"]) =>
    chatReducer(state, {
      type: "event",
      at: 20,
      event: { type: "helper", id, goal: id, index: 0, count: 1, status, batch, summary: "Found" },
    });
  const start = { type: "turn.start", at: 50, origin: "helpers" } as const;
  let state = send(send(initialChatState, "a", "1", "done"), "b", "2", "running");
  state = chatReducer(state, { type: "event", at: 50, event: start });
  const wake = () => timeline(state).find((entry) => entry.kind === "wake");
  assert.deepEqual(
    wake()?.helpers?.map(({ id }) => id),
    ["a"],
  );
  assert.deepEqual(Object.keys(state.helpers), ["b"]);
  state = chatReducer(state, { type: "event", at: 60, event: start });
  assert.deepEqual(
    wake()?.helpers?.map(({ id }) => id),
    ["a"],
    "a reconnect repeats the start",
  );
});
