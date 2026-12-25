import assert from "node:assert/strict";
import { test } from "node:test";

import type { Helper } from "../chat.ts";
import type { TimelineEntry } from "../chat/timeline.ts";
import {
  liveVoiceContext,
  recentLines,
  spokenLines,
  VOICE_CONTEXT_CHARS,
  voiceContext,
} from "./context.ts";
import { threadWithoutCallMarks } from "./thread.ts";

const you = (text: string, at = 1): TimelineEntry => ({
  kind: "user",
  id: `u-${text}`,
  text,
  at,
  rowId: null,
  attachments: [],
});
const bot = (text: string, live = false): TimelineEntry => ({
  kind: "turn",
  id: `t-${text}`,
  live,
  groups: [
    { kind: "work", id: "w", steps: [], reasoning: "", live: false, images: [] },
    { kind: "text", id: `g-${text}`, text, rowId: null, streaming: live },
  ],
  plan: null,
  links: [],
  status: null,
  startedAt: null,
  endedAt: null,
});

test("what a spoken turn carries is what was said, not the work behind it", () => {
  const lines = spokenLines([
    you("Check the weather"),
    { kind: "time", id: "time", at: 1 },
    bot("Sunny all day.\n\n```json\n{}\n```"),
    bot("Half a sen", true),
  ]);
  assert.deepEqual(lines, [
    { who: "person", text: "Check the weather" },
    { who: "bot", text: "Sunny all day." },
  ]);
});

test("it keeps about the last twenty turns, newest first, within its budget", () => {
  const lines = Array.from({ length: 60 }, (_, i) => ({
    who: i % 2 ? ("bot" as const) : ("person" as const),
    text: `line ${i}`,
  }));
  const kept = recentLines(lines, { chars: 100_000 });
  assert.equal(kept.length, 40);
  assert.equal(kept[0]?.text, "line 20");
  assert.equal(kept.at(-1)?.text, "line 59");

  const long = Array.from({ length: 30 }, (_, i) => ({
    who: "person" as const,
    text: `${i} ${"word ".repeat(400)}`,
  }));
  const fitted = recentLines(long, { chars: 3000 });
  assert.ok(fitted.reduce((sum, line) => sum + line.text.length + 12, 0) <= 3000);
  assert.ok(fitted.at(-1)?.text.startsWith("29 "));
  assert.ok(fitted.at(-1)?.text.endsWith("…"), "one long answer is clipped");
});

test("the context tells the Bot how to end the call and fits what Hermes keeps", () => {
  const entries = Array.from({ length: 80 }, (_, i) =>
    i % 2 ? bot(`answer ${i} ${"x".repeat(500)}`) : you(`question ${i}`),
  );
  const context = voiceContext(entries, "tr");
  assert.ok(context.length <= VOICE_CONTEXT_CHARS);
  assert.match(context, /::hangup alone on the last line/);
  assert.match(context, /User: question 78\nAssistant: answer 79/);
});

test("the context names the language the call hears and how the Bot moves it", () => {
  assert.match(voiceContext([], "tr"), /hears the person in Turkish \(tr\)/);
  assert.match(voiceContext([], "auto"), /detects the language/);
  assert.match(voiceContext([], "tr"), /::language\{code\} alone on the first line/);
});

test("the context holds what the Bot said on the call that no message holds", () => {
  const context = voiceContext([], "en", { asked: "Are you still there?" });
  assert.match(context, /you just asked the person: Are you still there\?/);
  assert.doesNotMatch(voiceContext([], "en"), /asked the person/);
});

test("the context numbers the jobs under way as the screen does and tells how to stop one", () => {
  const job = (id: string, goal: string): Helper => ({
    id,
    goal,
    index: 0,
    count: 1,
    status: "running",
    turnAt: 1,
  });
  const notes = {
    jobs: [job("sa-1", "Find a hotel\nIn Izmir"), job("sa-2", "Compare the offers\nAll three")],
    work: "x".repeat(700),
    unfinished: "y".repeat(900),
    untold: true,
  };
  const exchange = Array.from({ length: 40 }, () => ({
    who: "person" as const,
    text: "z".repeat(500),
  }));
  for (const context of [
    voiceContext([you("z".repeat(9000))], "tr", notes),
    liveVoiceContext(exchange, "forget it", notes),
  ]) {
    assert.match(context, /2\. "Compare the offers" \(subagent_id sa-2\)/);
    assert.match(context, /Tell it after your answer/);
    assert.ok(context.length <= VOICE_CONTEXT_CHARS);
    assert.match(context, /User: z+/, "the conversation still fits");
  }
  assert.doesNotMatch(voiceContext([], "tr"), /subagent_id/);
});

test("a live voice's turn carries what was said on the call and the request it restated", () => {
  const exchange = Array.from({ length: 60 }, (_, i) => ({
    who: i % 2 ? ("bot" as const) : ("person" as const),
    text: `line ${i} ${"y".repeat(300)}`,
  }));
  const context = liveVoiceContext(exchange, "  book the  room ");
  assert.ok(context.length <= VOICE_CONTEXT_CHARS);
  assert.match(context, /::hangup alone on the last line/);
  assert.match(
    context,
    /Assistant: line 59 y+\n\(The voice restated the request as: book the room\)$/,
  );
  assert.doesNotMatch(context, /::language/, "a live voice hears every language itself");
  assert.doesNotMatch(liveVoiceContext([]), /restated/);
});

test("a reply in the thread keeps its words and loses the call marks", () => {
  const entries = [you("Bye"), bot("::language{en}\nBye, talk soon!\n::hangup")];
  const shown = threadWithoutCallMarks(entries);
  const turn = shown[1];
  assert.ok(turn?.kind === "turn");
  const text = turn.groups.find((group) => group.kind === "text");
  assert.equal(text?.kind === "text" && text.text, "Bye, talk soon!");
  const plain = [you("Hi"), bot("Hello.")];
  assert.equal(threadWithoutCallMarks(plain), plain, "a thread without one stays the same object");
});
