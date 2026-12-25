import assert from "node:assert/strict";
import { test } from "node:test";

import type { ChatEvent } from "../schemas/chat";
import { SuggestionDesk } from "./desk";
import { readSuggestion } from "./prompt";

const settle = () => new Promise((resolve) => setImmediate(resolve));

function chat(on = true) {
  let asked = 0;
  const desk = new SuggestionDesk({
    person: async () => (on ? { name: "Ada", language: "en" } : null),
    ask: async () => {
      asked += 1;
      return "Send it to the team";
    },
  });
  const hear = desk.observeTurn("bot", null);
  const reply = async (rowId: number, end: Partial<ChatEvent> = {}) => {
    hear({ type: "turn.start", at: rowId, by: { id: "person:u1", name: "Ada" } } as ChatEvent);
    hear({
      type: "turn.end",
      status: "complete",
      text: "Done",
      assistantRowId: rowId,
      ...end,
    } as ChatEvent);
    await settle();
  };
  return { desk, hear, reply, asked: () => asked };
}

test("a finished reply offers its writer one next message, which the next turn takes away", async () => {
  const { desk, hear, reply } = chat();
  const heard: string[] = [];
  desk.subscribe("bot", null, "u1", (text) => heard.push(text));
  desk.subscribe("bot", null, "u2", () => assert.fail("another person heard it"));
  await reply(1);
  assert.deepEqual(heard, ["Send it to the team"]);
  assert.equal(desk.current("bot", null, "u1"), "Send it to the team");
  assert.equal(desk.current("bot", null, "u2"), null);
  hear({ type: "turn.start", at: 2 } as ChatEvent);
  assert.equal(desk.current("bot", null, "u1"), null);
});

test("nothing is asked for a closed chat, a stopped reply or work still going on", async () => {
  const { desk, hear, reply, asked } = chat();
  await reply(1);
  const release = desk.subscribe("bot", null, "u1", () => undefined);
  await reply(2, { status: "interrupted" } as Partial<ChatEvent>);
  hear({
    type: "helper",
    id: "h",
    goal: "Read",
    index: 0,
    count: 1,
    status: "running",
  } as ChatEvent);
  await reply(3);
  release();
  assert.equal(asked(), 0);
  const off = chat(false);
  off.desk.subscribe("bot", null, "u1", () => undefined);
  await off.reply(1);
  assert.equal(off.asked(), 0);
});

test("an answer that is no short message is left out", () => {
  assert.equal(readSuggestion('"Now do the same for March"'), "Now do the same for March");
  for (const answer of ["NONE", "/new", "Two\nlines", "a ".repeat(15), ""])
    assert.equal(readSuggestion(answer), null);
});
