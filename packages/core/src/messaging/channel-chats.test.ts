import assert from "node:assert/strict";
import { test } from "node:test";

import type { ChannelChats, ChannelMessage } from "@novogent/api/schemas/channel-chats";

import { channelRows, closedByPlatform, everyChat } from "./channel-chats.ts";

const chat = (id: string): ChannelChats["chats"][number] => ({
  id,
  platform: "telegram",
  group: false,
  name: id,
  link: null,
  mine: false,
  at: null,
  last: null,
});

test("a conversation that moved between pages is listed once, and private ones count by app", () => {
  const pages = [
    { chats: [chat("a"), chat("b")], closed: ["telegram"], next: 50 },
    { chats: [chat("b"), chat("c")], closed: ["whatsapp", "telegram"], next: null },
  ];
  assert.deepEqual(
    everyChat(pages).map(({ id }) => id),
    ["a", "b", "c"],
  );
  assert.deepEqual(closedByPlatform(pages), [
    ["telegram", 2],
    ["whatsapp", 1],
  ]);
});

test("a run of one writer opens once, and a pause of an hour gets a time", () => {
  const start = Date.UTC(2026, 0, 5, 12);
  const message = (id: string, minutes: number, name: string): ChannelMessage => ({
    id,
    from: "them",
    name,
    text: id,
    at: start + minutes * 60_000,
    files: [],
  });
  const rows = channelRows([
    message("1", 0, "Deniz"),
    message("2", 1, "Deniz"),
    message("3", 2, "Sam"),
    message("4", 90, "Sam"),
  ]);
  assert.deepEqual(
    rows.map((row) => (row.kind === "time" ? "time" : `${row.id}${row.opens ? "+" : ""}`)),
    ["time", "1+", "2", "3+", "time", "4+"],
  );
});
