import assert from "node:assert/strict";
import { test } from "node:test";

import type { TimelineEntry } from "../chat/timeline.ts";
import { spokenLog, type SpokenLogStorage } from "./spoken-log.ts";

function memory(): SpokenLogStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
  };
}

const message = (id: string, text: string, at: number | null): TimelineEntry => ({
  kind: "user",
  id,
  text,
  at,
  rowId: 1,
  attachments: [],
});

test("a message said on a call is marked as spoken on this device", () => {
  const log = spokenLog(memory());
  const at = Date.UTC(2026, 10, 29, 10);
  log.add("ada", "Book the train for Friday", at);
  const spoken = log.spokenIn("ada", [
    message("a", "Book the train  for Friday", at + 3000),
    message("b", "Book the train for Friday", at + 60 * 60_000),
    message("c", "Something typed", at + 1000),
    message("d", "Book the train for Friday", null),
  ]);
  assert.deepEqual([...spoken], ["a"]);
  assert.equal(log.spokenIn("bora", [message("a", "Book the train for Friday", at)]).size, 0);
});

test("storage that refuses or holds something else reads as nothing spoken", () => {
  const broken: SpokenLogStorage = {
    getItem: () => {
      throw new Error("denied");
    },
    setItem: () => {
      throw new Error("denied");
    },
  };
  const log = spokenLog(broken);
  log.add("ada", "Hello", 1);
  assert.equal(log.spokenIn("ada", [message("a", "Hello", 1)]).size, 0);
  const odd = memory();
  odd.map.set("novogent:spoken:ada", '{"not":"a list"}');
  assert.equal(spokenLog(odd).spokenIn("ada", [message("a", "Hello", 1)]).size, 0);
  assert.equal(spokenLog(null).spokenIn("ada", [message("a", "Hello", 1)]).size, 0);
});

test("the log keeps the newest marks only", () => {
  const store = memory();
  const log = spokenLog(store);
  for (let i = 0; i < 250; i++) log.add("ada", `turn ${i}`, i);
  const kept: unknown = JSON.parse(store.map.get("novogent:spoken:ada") ?? "[]");
  assert.ok(Array.isArray(kept) && kept.length === 200);
});
