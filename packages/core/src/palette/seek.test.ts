import assert from "node:assert/strict";
import { test } from "node:test";

import { passageFit, pickPassage, readSeek, seekMarks, seekParam } from "./seek.ts";

const parts = (quote: string) =>
  quote
    .split(/(\[[^\]]+\])/)
    .filter(Boolean)
    .map((text) =>
      text.startsWith("[") ? { text: text.slice(1, -1), match: true } : { text, match: false },
    );

test("a found passage survives the trip through the address", () => {
  const param = seekParam({ from: "bot", parts: parts("…we keep the [zebra] in the north field") });
  const target = readSeek(param);
  assert.ok(target);
  assert.equal(target.from, "bot");
  assert.deepEqual(target.words, ["we", "keep", "the", "zebra", "in", "the", "north", "field"]);
  assert.deepEqual(seekMarks(target), ["zebra"]);
});

test("an address value that is not a passage is refused", () => {
  assert.equal(readSeek(""), null);
  assert.equal(readSeek("x:hello"), null);
  // A quote with nothing marked cannot say which words were searched.
  assert.equal(readSeek("b:just words"), null);
});

test("the quote is cut to a short length, and marks inside its text cannot forge a match", () => {
  const long = seekParam({
    from: "you",
    parts: [
      { text: "lead ".repeat(200), match: false },
      { text: "zebra", match: true },
      { text: " tail".repeat(200), match: false },
    ],
  });
  assert.ok(long.length <= 402);
  const kept = readSeek(long);
  assert.ok(kept);
  assert.deepEqual(seekMarks(kept), ["zebra"]);
  const forged = readSeek(
    seekParam({ from: "you", parts: [{ text: ">>>sneaky<<< word", match: false }] }),
  );
  assert.equal(forged, null);
});

test("the fit is the longest run of the quote's words that holds a searched word", () => {
  const target = readSeek(
    seekParam({ from: "bot", parts: parts("keep the [zebra] in the north") }),
  );
  assert.ok(target);
  assert.equal(passageFit(target, "We keep the Zebra in the north field."), 6);
  assert.equal(passageFit(target, "keep the horse in the north"), 0);
  assert.equal(passageFit(target, "a zebra appeared"), 1);
});

test("the message holding the passage is picked, from the same writer, newer on a tie", () => {
  const target = readSeek(
    seekParam({ from: "bot", parts: parts("we keep the [zebra] in the north field") }),
  );
  assert.ok(target);
  const messages = [
    { from: "bot" as const, text: "We keep the zebra in the north field." },
    { from: "you" as const, text: "we keep the zebra in the north field" },
    { from: "bot" as const, text: "Earlier: we keep the zebra in the north field, yes." },
  ];
  assert.equal(pickPassage(messages, target, false), 2);
  assert.equal(pickPassage(messages.slice(0, 2), target, false), 0);
});

test("a weak match waits until the chat has settled, and none stays none", () => {
  const target = readSeek(
    seekParam({ from: "you", parts: parts("please remember the [zebra] for tomorrow morning") }),
  );
  assert.ok(target);
  const messages = [{ from: "you" as const, text: "the zebra is here" }];
  assert.equal(pickPassage(messages, target, false), -1);
  assert.equal(pickPassage(messages, target, true), 0);
  assert.equal(pickPassage([{ from: "you", text: "nothing alike" }], target, true), -1);
});
