import assert from "node:assert/strict";
import { test } from "node:test";

import { cutQuote, hasFormatting, nthOf, placeQuote, withQuotes } from "./quotes.ts";

const quote = (text: string, note = "") => ({ id: text, text, note, from: null });

test("each quoted passage goes with its own comment, and the message after them all", () => {
  assert.equal(withQuotes([], " just words "), "just words");
  assert.equal(withQuotes([quote("First\n\nSecond")], "why?"), "> First\n>\n> Second\n\nwhy?");
  assert.equal(
    withQuotes([quote("One", "too slow"), quote("Two"), quote("Three", "agreed")], "Go on."),
    "> One\n\ntoo slow\n\n> Two\n\n> Three\n\nagreed\n\n---\n\nGo on.",
  );
  assert.equal(withQuotes([quote("One", "too slow")], ""), "> One\n\ntoo slow");
  assert.equal(cutQuote("x".repeat(900)), `${"x".repeat(500)}…`);
});

test("quoted words are found again across runs and paragraphs, and as the one that was picked", () => {
  const runs = ["Ship ", "it", " today.", "Then ship it again."];
  assert.deepEqual(placeQuote(runs, "Ship it today.\n\nThen"), {
    start: { run: 0, at: 0 },
    end: { run: 3, at: 4 },
  });
  const nth = nthOf("go and go and go", "go", "go and ");
  assert.equal(nth, 1);
  assert.deepEqual(placeQuote(["go and go and go"], "go", nth)?.start, { run: 0, at: 7 });
  assert.equal(placeQuote(runs, "never said"), null);
});

test("a person's plain words stay plain, and Markdown is told from them", () => {
  for (const plain of ["2*3*4 is 24", "a file_name_here", "see https://example.com", "one\ntwo"])
    assert.equal(hasFormatting(plain), false, plain);
  for (const rich of ["**now**", "- one\n- two", "> said\n\nyes", "[here](https://example.com)"])
    assert.equal(hasFormatting(rich), true, rich);
});
