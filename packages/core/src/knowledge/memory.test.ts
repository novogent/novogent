import assert from "node:assert/strict";
import { test } from "node:test";

import type { MemoryEntry, MemoryOverview } from "@novogent/api/schemas/memory";

import {
  groupMemory,
  memoryEntryKey,
  memoryLength,
  rememberRequest,
  roomAfterEdit,
  roomLevel,
  roomShare,
} from "./memory.ts";

const entry = (id: number, kind: MemoryEntry["kind"], text: string): MemoryEntry => ({
  id: `memory:${kind === "work" ? "memory" : "profile"}:${id}:${"a".repeat(12)}`,
  kind,
  text,
});

test("entries group by kind and keep Hermes's order within each", () => {
  const groups = groupMemory([
    entry(0, "work", "Ships on Fridays"),
    entry(1, "work", "Repo lives in ~/code/app"),
    entry(2, "people", "Prefers short answers"),
  ]);
  assert.deepEqual(
    groups.work.map((e) => e.text),
    ["Ships on Fridays", "Repo lives in ~/code/app"],
  );
  assert.deepEqual(
    groups.people.map((e) => e.text),
    ["Prefers short answers"],
  );
  assert.deepEqual(groupMemory([]), { work: [], people: [] });
});

test("an entry keeps its key when an earlier entry goes and its position moves", () => {
  const fp = "0123456789ab";
  assert.equal(memoryEntryKey(`memory:memory:3:${fp}`), memoryEntryKey(`memory:memory:2:${fp}`));
  assert.notEqual(
    memoryEntryKey(`memory:memory:3:${fp}`),
    memoryEntryKey(`memory:profile:3:${fp}`),
  );
  assert.notEqual(
    memoryEntryKey(`memory:memory:3:${fp}`),
    memoryEntryKey("memory:memory:3:ba9876543210"),
  );
});

test("length counts code points the way Hermes does, not UTF-16 units", () => {
  // Mathematical script A (U+1D49C) is one code point and two UTF-16 units, like most emoji.
  const wide = String.fromCodePoint(0x1d49c);
  assert.equal(memoryLength("Çay ılık"), 8);
  assert.equal(memoryLength(`a${wide}b`), 3);
  assert.equal(`a${wide}b`.length, 4);
});

test("room is plenty, nearly full from nine tenths, and full at the budget", () => {
  assert.equal(roomLevel(100, 2200), "plenty");
  assert.equal(roomLevel(1980, 2200), "nearlyFull");
  assert.equal(roomLevel(2200, 2200), "full");
  assert.equal(roomLevel(2400, 2200), "full");
  assert.equal(roomLevel(5000, null), "plenty", "no budget reported: never full");
  assert.equal(roomShare(1100, 2200), 0.5);
  assert.equal(roomShare(3000, 2200), 1);
  assert.equal(roomShare(10, null), null);
});

test("an edit fits when the replaced text stays inside the kind's budget", () => {
  const notes = entry(0, "work", "x".repeat(100));
  const overview: MemoryOverview = {
    entries: [notes],
    room: {
      work: { used: 2150, limit: 2200, on: true },
      people: { used: 0, limit: 1375, on: true },
    },
    service: null,
  };
  assert.deepEqual(roomAfterEdit(overview, notes, "y".repeat(150)), { fits: true, over: 0 });
  assert.deepEqual(roomAfterEdit(overview, notes, "y".repeat(160)), { fits: false, over: 10 });
  assert.deepEqual(
    roomAfterEdit(overview, notes, `  ${"y".repeat(150)}  `),
    { fits: true, over: 0 },
    "surrounding space is trimmed before it is saved, so it does not count",
  );
  const open = {
    ...overview,
    room: { ...overview.room, work: { used: 2150, limit: null, on: true } },
  };
  assert.deepEqual(roomAfterEdit(open, notes, "y".repeat(9000)), { fits: true, over: 0 });
});

test("a request to remember is one English sentence for the Bot", () => {
  assert.equal(
    rememberRequest("  I take tea, not coffee "),
    "Please remember this: I take tea, not coffee.",
  );
  assert.equal(rememberRequest("Call me Ada!"), "Please remember this: Call me Ada!");
  assert.equal(
    rememberRequest("Deploys wait for QA…"),
    "Please remember this: Deploys wait for QA…",
  );
});
