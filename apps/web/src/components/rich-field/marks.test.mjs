import assert from "node:assert/strict";
import { test } from "node:test";

import { marksOf, newLineAt, toggleSign } from "./marks.ts";

/** The text as drawn: hidden signs gone, a bullet and a task's box in their sign's place. */
function drawn(text, caret = null) {
  const cuts = marksOf(text, caret)
    .flatMap((mark) =>
      mark.kind === "hide"
        ? [{ ...mark, as: "" }]
        : mark.kind === "bullet"
          ? [{ ...mark, as: "• " }]
          : mark.kind === "task"
            ? [{ ...mark, as: mark.done ? "[done] " : "[open] " }]
            : [],
    )
    .sort((a, b) => a.from - b.from);
  let out = "";
  let at = 0;
  for (const cut of cuts) {
    assert.ok(cut.from >= at, "no two marks cover the same text");
    out += text.slice(at, cut.from) + cut.as;
    at = cut.to;
  }
  return out + text.slice(at);
}

test("Markdown is drawn without its signs, and plain words are left alone", () => {
  assert.equal(
    drawn("## Plan\n\n- **Ship** `it`\n  - ~~later~~\n- [x] done\n> see [docs](https://a.example)"),
    "Plan\n\n• Ship it\n• later\n[done] done\nsee docs",
  );
  for (const plain of [
    "my_file_name.ts",
    "#tag",
    "-5 degrees",
    "[note] to self",
    "a <T> b",
    "Title\n---x",
  ])
    assert.equal(drawn(plain), plain);
});

test("the signs around words show while the caret is among them", () => {
  assert.equal(drawn("a **bold** word", 5), "a **bold** word");
  assert.equal(drawn("a **bold** word", 10), "a bold word", "just written, they are gone");
});

test("a link shows its words, and all of it when it carries a title", () => {
  assert.equal(drawn("a [word](https://example.com) b"), "a word b");
  const titled = 'a [word](https://example.com "more") b';
  assert.equal(drawn(titled), titled);
});

test("a table is drawn whole until the caret is in it", () => {
  const text = "| A | B |\n| --- | --- |\n| **1** | 2 |\n\nafter";
  const table = marksOf(text, text.length).find((mark) => mark.kind === "table");
  assert.deepEqual(table?.rows, [
    ["A", "B"],
    ["1", "2"],
  ]);
  assert.equal(
    marksOf(text, 3).some((mark) => mark.kind === "table"),
    false,
  );
});

test("a new line goes on with the list, and ends it on an item without words", () => {
  const typed = (text) => {
    const { from, to, insert } = newLineAt(text, text.length);
    return text.slice(0, from) + insert + text.slice(to);
  };
  assert.equal(typed("- one"), "- one\n- ");
  assert.equal(typed("9. one"), "9. one\n10. ");
  assert.equal(typed("- [x] one"), "- [x] one\n- [ ] ");
  assert.equal(typed("- one\n- "), "- one\n");
  assert.equal(typed("> said"), "> said\n> ");
  assert.equal(typed("```\n- one"), "```\n- one\n");
  assert.equal(typed("words"), "words\n");
});

test("bold and italic go on and off without taking each other's signs", () => {
  const applied = (text, from, to, sign) => {
    const edit = toggleSign(text, from, to, sign);
    return text.slice(0, edit.from) + edit.insert + text.slice(edit.to);
  };
  assert.equal(applied("a word", 2, 6, "**"), "a **word**");
  assert.equal(applied("a **word**", 4, 8, "**"), "a word");
  assert.equal(applied("a **word**", 4, 8, "*"), "a ***word***");
});
