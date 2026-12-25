import assert from "node:assert/strict";
import { test } from "node:test";

import type { ReplyNote } from "@novogent/api/schemas/memory";

import { answerableAgain, chatReplies, leavesSomething, notesByReply } from "./reply-notes.ts";
import type { TimelineEntry } from "./timeline.ts";

const BOT = `b~${"a".repeat(32)}`;
const said = (rowId: number, at: number): TimelineEntry => ({
  kind: "user",
  id: `u${rowId}`,
  text: "When do invoices go out?",
  at,
  rowId,
  attachments: [],
});
const reply = (id: string, startedAt: number, endedAt: number | null): TimelineEntry => ({
  kind: "turn",
  id,
  live: endedAt === null,
  groups: [],
  plan: null,
  links: [],
  status: null,
  startedAt,
  endedAt,
});
const used = (id: string, at: number): ReplyNote => ({
  kind: "used",
  id,
  botId: BOT,
  at,
  count: 1,
});
const wrote = (id: string, at: number): ReplyNote => ({
  kind: "wrote",
  id,
  botId: BOT,
  at,
  change: `c-${id}`,
  act: "saved",
  state: "latest",
  text: "Invoices go out on the 5th.",
});

test("a note stands under the reply it belongs to, before and after the chat is read again", () => {
  const entries = [
    said(1, 10_000),
    reply("r1", 12_000, 20_000),
    said(2, 60_000),
    reply("r2", 62_000, 70_000),
  ];
  const placed = notesByReply(chatReplies(entries, BOT), [
    used("first", 9_900),
    wrote("late", 40_000),
    // The message before got no reply, so its recall says nothing about this one.
    used("lost", 55_000),
    used("second", 59_900),
    wrote("inside", 65_000),
    wrote("after", 90_000),
  ]);
  assert.equal(placed.get("r1")?.used?.id, "first");
  assert.deepEqual(
    placed.get("r1")?.wrote.map(({ id }) => id),
    ["late"],
  );
  assert.equal(placed.get("r2")?.used?.id, "second");
  assert.deepEqual(
    placed.get("r2")?.wrote.map(({ id }) => id),
    ["inside", "after"],
  );
});

test("a reply that only looked things up leaves nothing; one that sent or changed does", () => {
  const did = (tool: string) => {
    const step = { id: "s", tool, at: 0, status: "done" as const };
    const work = { kind: "work" as const, id: "w", steps: [step], reasoning: "", images: [] };
    const turn = reply("r1", 1, 2);
    assert.ok(turn.kind === "turn");
    return leavesSomething({ ...turn, groups: [{ ...work, live: false }] });
  };
  for (const tool of ["web_search", "read_file", "mcp_mail_list_messages"])
    assert.equal(did(tool), false, tool);
  for (const tool of ["write_file", "terminal", "send_message", "mcp_mail_send"])
    assert.equal(did(tool), true, tool);
});

test("only the last reply to the reader's own plain message is answered again", () => {
  const entries = [said(1, 10_000), reply("r1", 12_000, 20_000)];
  assert.deepEqual(
    answerableAgain(entries, () => true),
    { reply: "r1", rowId: 1, text: "When do invoices go out?", leaves: false },
  );
  assert.equal(
    answerableAgain(entries, () => false),
    null,
    "somebody else's message",
  );
  assert.equal(
    answerableAgain([said(1, 10_000), reply("r1", 12_000, null)], () => true),
    null,
    "a reply being written",
  );
});
