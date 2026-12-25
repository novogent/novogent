import assert from "node:assert/strict";
import { test } from "node:test";

import {
  goingFiles,
  joinSource,
  packTaken,
  splitSource,
  takeable,
  takenRange,
  taskWords,
  type TakenMessage,
} from "./taken.ts";
import type { TimelineEntry } from "./timeline.ts";

const message = (id: string, text: string, given: Partial<TakenMessage> = {}): TakenMessage => ({
  id,
  rowId: 1,
  who: "Ada",
  other: false,
  text,
  at: null,
  files: [],
  ...given,
});
const words = { attached: "Attached:", locale: "en" };

test("takes what people and the Bot said, never a step, a wake or a message on its way", () => {
  const user = { kind: "user", at: null, attachments: [] } as const;
  const entries: TimelineEntry[] = [
    { ...user, id: "u1", rowId: 1, text: "The offer", author: { id: "person:2", name: "Cem" } },
    { kind: "wake", id: "w", origin: "command", at: null },
    {
      kind: "turn",
      id: "t1",
      live: false,
      groups: [
        { kind: "work", id: "g1", steps: [], reasoning: "Hidden", live: false, images: [] },
        { kind: "text", id: "g2", text: "It is ready.", rowId: 3, streaming: false },
      ],
      plan: null,
      links: [],
      status: null,
      startedAt: null,
      endedAt: null,
    },
    { ...user, id: "u2", rowId: null, text: "On its way", pending: "sending" },
  ];
  const taken = takeable(entries, {
    botId: "ada",
    botName: "Ada",
    reader: { id: "person:1", name: "Bora" },
  });
  assert.deepEqual(
    taken.map(({ id, who, other, text }) => [id, who, other, text]),
    [
      ["u1", "Cem", true, "The offer"],
      ["t1", "Ada", false, "It is ready."],
    ],
  );
});

test("copies whole messages up to the limit and says how many went", () => {
  const all = [message("a", "One"), message("b", "Two\nlines"), message("c", "x".repeat(200))];
  const { text, fits } = packTaken(all, { ...words, intro: "Copied:", max: 100 });
  assert.equal(fits, 2);
  assert.equal(text, "Copied:\n\n**Ada**\n\n> One\n\n**Ada**\n\n> Two\n> lines");
  assert.equal(packTaken([all[2]!], { ...words, intro: "", max: 100 }).fits, 0);
});

test("names only the files that go along, none left out and none past the limit", () => {
  const file = (name: string) =>
    ({ key: name, name, from: "chat", botId: "ada", door: "attachment", path: name }) as const;
  const all = [
    message("a", "One", { files: [file("a.pdf"), file("b.pdf")] }),
    message("b", "Two", { files: [file("b.pdf"), file("c.pdf"), file("d.pdf")] }),
  ];
  const { messages, files } = goingFiles(all, new Set(["a.pdf"]), 2);
  assert.deepEqual(
    files.map(({ name }) => name),
    ["b.pdf", "c.pdf"],
  );
  const { text } = packTaken(messages, { ...words, intro: "", max: 1000 });
  assert.equal(
    text,
    "**Ada**\n\n> One\n>\n> Attached: b.pdf\n\n**Ada**\n\n> Two\n>\n> Attached: b.pdf, c.pdf",
  );
});

test("takes a range in either direction and none from a message that is gone", () => {
  const all = [message("a", "1"), message("b", "2"), message("c", "3")];
  assert.deepEqual(takenRange(all, "c", "b"), ["b", "c"]);
  assert.deepEqual(takenRange(all, "gone", "b"), []);
});

test("names a task by its first words and keeps all of them", () => {
  assert.equal(taskWords([message("a", "Call the printer")], words), "Call the printer");
  assert.equal(
    taskWords([message("a", "## Plan\n\n- one\n- two")], words).endsWith("## Plan\n\n- one\n- two"),
    true,
  );
  assert.equal(taskWords([], words), "");
});

test("keeps where a card came from in its words, and leaves words that only look like it", () => {
  const chat = `b~${"a".repeat(32)}`;
  const source = { chat, rowId: 12 };
  assert.deepEqual(splitSource(joinSource("Do it", source)), { body: "Do it", source });
  assert.deepEqual(splitSource(joinSource("", { chat, rowId: null })), {
    body: "",
    source: { chat, rowId: null },
  });
  const typed = "Do it\n\nTaken from the chat: with/no/place";
  assert.deepEqual(splitSource(typed), { body: typed, source: null });
});
