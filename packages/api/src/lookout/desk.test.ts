import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { userAppearance } from "@novogent/db/schema/appearance";
import { user } from "@novogent/db/schema/auth";
import { lookoutNote } from "@novogent/db/schema/lookout";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { eq } from "drizzle-orm";

import type { ChatEvent } from "../schemas/chat";
import { noteQuote, splitNoteQuote, type LookoutNote } from "../schemas/lookout";
import { LookoutDesk, NoSuchNote } from "./desk";
import { readNote, withNote } from "./mark";

// The lookout through the desk the chat stream and sends drive: when a finished turn is checked,
// who sees the note, how answers and unanswered notes change what comes next, and the note a
// person sends to the Bot.

const MINUTE = 60_000;
const NOTE =
  "learn: The Bot sent the invoice to last year's address.\ntag: heads_up\nexplain:\n**The invoice went to the old address**\nThe Bot used the address on file from last year.";
let store: TestDatabase;
let at: number;
let asked: string[];
let desk: LookoutDesk;

beforeEach(async () => {
  store = createTestDatabase();
  await store.db.insert(user).values([
    { id: "user-1", name: "Deniz", email: "deniz@example.test" },
    { id: "user-2", name: "Ece", email: "ece@example.test" },
  ]);
  await store.db.insert(userAppearance).values({ userId: "user-1", lookout: true });
  at = Date.UTC(2026, 11, 2, 9, 0);
  asked = [];
  desk = new LookoutDesk({
    db: store.db,
    ask: async (_botId, _topic, text) => {
      asked.push(text);
      return text.includes("[Novogent lookout check]")
        ? NOTE
        : "**The old address was used**\nLast year's address was the one on file.";
    },
    now: () => at,
  });
});
afterEach(() => store.close());

/** A chat's live view that the test drives by hand. */
function chat() {
  let observer: ((event: ChatEvent) => void) | null = null;
  return {
    observe(next: (event: ChatEvent) => void) {
      observer = next;
      return () => {
        observer = null;
      };
    },
    turn(by: string | null, steps: number) {
      observer?.({ type: "turn.start", at, ...(by ? { by: { name: "Deniz", id: by } } : {}) });
      for (let step = 0; step < steps; step += 1)
        observer?.({ type: "step.end", id: `s${step}`, ok: true });
      observer?.({ type: "turn.end", status: "complete", text: "Done." });
    },
  };
}

const longWork = { by: "person:user-1", at: 0, steps: 4 };

test("longer work for a person with notes on shows one note to that person alone", async () => {
  const live = chat();
  desk.follow("ada", null, live);
  const heard = new Promise<LookoutNote | null>((resolve) =>
    desk.subscribe("ada", null, "user-1", resolve),
  );
  let other = false;
  desk.subscribe("ada", null, "user-2", () => {
    other = true;
  });
  live.turn("person:user-1", 3);
  const note = await heard;
  assert.equal(asked.length, 1);
  assert.match(asked[0] ?? "", /Deniz/);
  assert.equal(note?.tag, "heads_up");
  assert.equal(note?.learn, "The Bot sent the invoice to last year's address.");
  assert.equal(note?.title, "The invoice went to the old address");
  assert.equal(note?.opened, false);
  assert.deepEqual(await desk.current("user-1", "ada", null), note);
  assert.equal(await desk.current("user-2", "ada", null), null);
  assert.equal(other, false);
});

test("short work, a turn no person started, or notes off ask nothing", async () => {
  at = Date.UTC(2026, 11, 2, 9, 0);
  await desk.afterWork("ada", null, { by: "person:user-1", at, steps: 1 });
  await desk.afterWork("ada", null, { by: null, at: 0, steps: 9 });
  await desk.afterWork("ada", null, { by: "person:user-2", at: 0, steps: 9 });
  assert.equal(asked.length, 0);
});

test("an answered note shapes the next check, and notes let pass come less often", async () => {
  await desk.afterWork("ada", null, longWork);
  const first = await desk.current("user-1", "ada", null);
  assert.ok(first);
  await desk.answer("user-1", first.id, "known");
  assert.equal(await desk.current("user-1", "ada", null), null);
  await assert.rejects(desk.answer("user-1", first.id, "dismissed"), NoSuchNote);

  at += 21 * MINUTE;
  await desk.afterWork("ada", null, longWork);
  assert.match(asked[1] ?? "", /already know these[\s\S]*last year's address/);
  const second = await desk.current("user-1", "ada", null);
  assert.ok(second);
  await desk.passed("user-1", "ada", null);
  assert.ok(await desk.current("user-1", "ada", null));
  await desk.passed("user-1", "ada", null);
  assert.equal(await desk.current("user-1", "ada", null), null);

  // One unused note doubles the wait before the next.
  at += 21 * MINUTE;
  await desk.afterWork("ada", null, longWork);
  assert.equal(asked.length, 2);
  at += 20 * MINUTE;
  await desk.afterWork("ada", null, longWork);
  assert.equal(asked.length, 3);
});

test("an opened note keeps showing, rewrites in place and opens the person's message as a quote", async () => {
  await desk.afterWork("ada", "topic-1", longWork);
  const note = await desk.current("user-1", "ada", "topic-1");
  assert.ok(note);
  const opened = await desk.open("user-1", note.id);
  assert.equal(opened.opened, true);
  assert.equal(asked.length, 1);
  await desk.passed("user-1", "ada", "topic-1");
  await desk.passed("user-1", "ada", "topic-1");
  assert.ok(await desk.current("user-1", "ada", "topic-1"));
  const simpler = await desk.explain("user-1", note.id, "simpler");
  assert.equal(simpler?.title, "The old address was used");
  assert.match(asked[1] ?? "", /The Bot used the address on file from last year\./);
  assert.ok(simpler);
  await assert.rejects(desk.carry("user-1", note.id, "ada", null), NoSuchNote);
  await assert.rejects(desk.carry("user-2", note.id, "ada", "topic-1"), NoSuchNote);

  await desk.carry("user-1", note.id, "ada", "topic-1");
  const box = noteQuote(simpler, { intro: "Here is a side note I was shown:", tag: "Heads up" });
  const quoted = splitNoteQuote(`${box}Which address should it have used?`);
  assert.ok(quoted);
  assert.match(quoted.note, /^Here is a side note I was shown:\n\n> \*\*Heads up\*\* · /);
  assert.match(quoted.note, /\n> \*\*The old address was used\*\*\n/);
  assert.equal(quoted.rest, "Which address should it have used?");
  assert.equal(splitNoteQuote("Which address should it have used?"), null);
  const message = withNote({ id: note.id, name: "Deniz" }, quoted.note, quoted.rest);
  assert.match(message, /Deniz did not write the note/);
  assert.deepEqual(readNote(message), { id: note.id, ...quoted });
  assert.equal(readNote("Which address should it have used?"), null);
  const [row] = await store.db.select().from(lookoutNote).where(eq(lookoutNote.id, note.id));
  assert.equal(row?.state, "asked");
  assert.equal(await desk.current("user-1", "ada", "topic-1"), null);
});
