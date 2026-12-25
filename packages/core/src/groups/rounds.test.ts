import assert from "node:assert/strict";
import { test } from "node:test";

import type { GroupItem } from "@novogent/api/schemas/groups";

import { initialRoomState, roomTimeline } from "./room.ts";
import { betweenBots, roomRows } from "./rounds.ts";

const members = [
  { id: "ada", name: "Ada", handle: "ada" },
  { id: "bora", name: "Bora", handle: "bora" },
];
const people = ["Deniz Kaya"];

const said = (seq: number, id: string): GroupItem => ({
  kind: "said",
  id,
  seq,
  at: 1_000 + seq,
  from: { kind: "person", id: "u1", name: "Deniz Kaya" },
  text: "Plan the launch",
});
const reply = (seq: number, botId: string, text: string): GroupItem => ({
  kind: "reply",
  id: `r${seq}`,
  seq,
  at: 1_000 + seq,
  botId,
  text,
  discussion: "d1",
  steps: [],
});
const note = (
  seq: number,
  kind: "passed" | "ended" | "failed",
  botId?: string,
  discussion = "d1",
): GroupItem => ({
  kind: "note",
  id: `n${seq}`,
  seq,
  at: 1_000 + seq,
  note: kind,
  discussion,
  ...(botId ? { botId } : {}),
});
const rows = (items: GroupItem[]) =>
  roomRows(roomTimeline({ ...initialRoomState, items }, members), items, members, people);

const exchange = [
  said(1, "d1"),
  reply(2, "ada", "@bora take the venue."),
  reply(3, "bora", "@ada done, the hall is free."),
  reply(4, "ada", "@bora thanks, I add the date."),
  reply(5, "bora", "The hall is booked for Friday."),
];

test("a finished round folds what Bots said to each other and keeps its last reply", () => {
  assert.deepEqual(
    rows(exchange).filter((row) => row.kind === "fold"),
    [],
    "nothing folds while the round runs",
  );
  const done = rows([...exchange, note(6, "ended")]);
  assert.deepEqual(
    done.filter((row) => row.kind !== "time").map((row) => row.kind),
    ["person", "fold", "section"],
  );
  const fold = done.find((row) => row.kind === "fold");
  assert.equal(fold?.kind === "fold" ? fold.count : 0, 3);
  assert.deepEqual(fold?.kind === "fold" ? fold.botIds : [], ["ada", "bora"]);
});

test("a reply to a person, a question to nobody and a file stay open", () => {
  const is = (text: string) => betweenBots({ botId: "ada", text }, members, people);
  assert.equal(is("@bora can you book it?"), true);
  assert.equal(is("@bora, Deniz wants Friday."), false);
  assert.equal(is("@bora booked it.\nIs Friday fine?"), false);
  assert.equal(is("The hall is booked."), false);
  assert.equal(is("@bora here it is\nMEDIA:/files/plan.pdf"), false);
});

test("one line names the Bots that only read, and never one that failed or spoke", () => {
  const quiet = (items: GroupItem[]) =>
    rows(items).flatMap((row) => (row.kind === "quiet" ? [row.botIds] : []));
  const start = [said(1, "d1"), reply(2, "ada", "Friday."), note(3, "passed", "bora")];
  assert.deepEqual(quiet(start), []);
  assert.deepEqual(quiet([...start, note(4, "passed", "ada"), note(5, "ended")]), [["bora"]]);
  assert.deepEqual(quiet([...start, note(4, "failed", "bora"), note(5, "ended")]), []);
});
