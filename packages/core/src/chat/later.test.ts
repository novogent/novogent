import assert from "node:assert/strict";
import { test } from "node:test";

import type { LaterMessage } from "@novogent/api/schemas/later";

import { LaterNews, UNREAD_CHOICES } from "../notifications/desktop.ts";
import type { NoteTranslate } from "../notifications/notes.ts";
import { splitLater } from "./later.ts";

const message = (id: string, given: Partial<LaterMessage> = {}): LaterMessage => ({
  id,
  chat: "ada",
  text: "The offer",
  files: [],
  sendAt: 1000,
  state: "waiting",
  problem: null,
  ...given,
});

test("a chat shows only its own messages, each by what became of it", () => {
  const shown = splitLater(
    [
      message("a"),
      message("b", { state: "unsent", problem: "paused" }),
      message("c", { state: "late" }),
      message("d", { state: "sending" }),
      message("f", { state: "held" }),
      message("e", { chat: "ada/20261225_101010_abcdef" }),
    ],
    "ada",
  );
  const ids = (messages: readonly LaterMessage[]) => messages.map(({ id }) => id);
  assert.deepEqual(ids(shown.waiting), ["a", "d"]);
  assert.deepEqual(ids(shown.held), ["f"]);
  assert.deepEqual(ids(shown.unsent), ["b"]);
  assert.deepEqual(ids(shown.late), ["c"]);
});

test("a message that could not go is told once, never one found at the first reading", () => {
  const t: NoteTranslate = (key) => key;
  const choices = { ...UNREAD_CHOICES, hideContent: false };
  const news = new LaterNews();
  const old = message("old", { state: "unsent", problem: "gone" });
  const group = message("new", { chat: "group/g1", state: "unsent", problem: "paused" });
  assert.deepEqual(news.hear([old], choices, t), []);
  const [note, ...more] = news.hear([old, group], choices, t);
  assert.deepEqual(more, []);
  assert.equal(note?.title, "notifications.note.unsent");
  assert.equal(note?.body, "chat.later.problem.paused The offer");
  assert.deepEqual(news.hear([old, group], choices, t), []);
});
