import assert from "node:assert/strict";
import { test } from "node:test";

import type { ReceivedRequest, SentRequest } from "@novogent/api/schemas/colleagues";

import { ColleagueNews, UNREAD_CHOICES } from "./desktop.ts";

const HOUR = 3_600_000;
const t = (key: string) => key.replace("notifications.note.colleagues.", "");
const now = Date.now();
const base = { title: "Figures", prompt: "Write them", due: now + 72 * HOUR, at: now };
const received = (id: string, over: Partial<ReceivedRequest> = {}): ReceivedRequest => ({
  ...base,
  id,
  from: { id: "deniz", name: "Deniz" },
  state: "waiting",
  botId: null,
  topic: null,
  text: null,
  ...over,
});
const sent = (state: "waiting" | "answered"): SentRequest => ({
  ...base,
  id: "mine",
  withdrawn: false,
  answers: [{ person: { id: "mert", name: "Mert" }, state, text: null, at: null }],
});
const keys = (notes: { eventId?: string }[]) => notes.map(({ eventId }) => eventId);

test("a new request, its last day and the end of an own one are told once each", () => {
  const news = new ColleagueNews();
  // What stands there when the app opens is no news.
  assert.deepEqual(news.hear([received("old")], [sent("waiting")], UNREAD_CHOICES, t), []);
  const lastDay = received("old", { at: now - 72 * HOUR, due: now + 12 * HOUR });
  const next = [lastDay, received("new"), received("done", { state: "answered" })];
  assert.deepEqual(keys(news.hear(next, [sent("answered")], UNREAD_CHOICES, t)), [
    "colleagues:remind:old",
    "colleagues:asked:new",
    "colleagues:closed:mine",
  ]);
  assert.deepEqual(news.hear(next, [sent("answered")], UNREAD_CHOICES, t), []);
});
