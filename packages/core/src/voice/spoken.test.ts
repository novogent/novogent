import assert from "node:assert/strict";
import { test } from "node:test";

import {
  hangsUp,
  languageMark,
  SentenceCutter,
  sentencesOf,
  speakable,
  withoutCallMarks,
} from "./spoken.ts";

const flat = (text: string) => text.replace(/\s+/g, " ").trim();

test("a reply read aloud drops code, tables, pictures, files and Markdown marks", () => {
  const reply = [
    "## The plan",
    "Here are **three** photos from the [trip report](https://example.com/report):",
    "![a beach](https://example.com/beach.png)",
    "MEDIA:/workspace/photos/a.jpg",
    "```js",
    "console.log(1)",
    "```",
    "| a | b |",
    "|---|---|",
    "- Want an `album`?",
    "> _Sure._",
  ].join("\n");
  assert.equal(
    flat(speakable(reply, "the link")),
    "The plan Here are three photos from the trip report: Want an album? Sure.",
  );
});

test("a bare address is said as the link, in the person's language", () => {
  assert.equal(
    speakable("See https://novogent.example/help for more.", "the link"),
    "See the link for more.",
  );
  assert.equal(speakable("Bak: <https://a.example/x>", "bağlantı"), "Bak: bağlantı");
  assert.equal(speakable("[https://a.example](https://a.example)", "the link"), "the link");
});

test("a code fence still open while the reply streams is not read", () => {
  assert.equal(flat(speakable("Running it now.\n```sh\nls -la", "the link")), "Running it now.");
});

test("the hang-up mark is never spoken or shown", () => {
  assert.equal(hangsUp("Bye, talk soon!\n::hangup"), true);
  assert.equal(hangsUp("We can ::hangup later"), false);
  assert.equal(withoutCallMarks("Bye, talk soon!\n::hangup"), "Bye, talk soon!");
  assert.equal(withoutCallMarks("Bye! ::hangup"), "Bye!");
  assert.equal(flat(speakable("Bye, talk soon!\n::hangup", "the link")), "Bye, talk soon!");
  assert.deepEqual(sentencesOf("Bye, talk soon! ::hangup", "the link"), ["Bye, talk soon!"]);
});

test("a mark still arriving at the end of a streaming reply does not flash", () => {
  assert.equal(withoutCallMarks("Take care!\n::han", true), "Take care!");
  assert.equal(withoutCallMarks("Take care!\n::han"), "Take care!\n::han");
  assert.equal(withoutCallMarks("Use a::b here", true), "Use a::b here");
});

test("the language mark moves the call and is never spoken or shown", () => {
  const reply = "::language{en}\nSure, let's go on in English.";
  assert.equal(languageMark(reply), "en");
  assert.equal(withoutCallMarks(reply), "Sure, let's go on in English.");
  assert.deepEqual(sentencesOf(reply, "the link"), ["Sure, let's go on in English."]);
  assert.equal(languageMark("We write ::language{en} in the docs"), null);
  assert.equal(languageMark("::language{English}\nHi"), null);
  assert.equal(withoutCallMarks("::language{e", true), "");
  assert.equal(withoutCallMarks("::lang", true), "");
  assert.equal(withoutCallMarks("Use ::b", true), "Use ::b");
});

test("each sentence is handed over once it is finished, and the tail at the end", () => {
  const cut = new SentenceCutter("the link");
  assert.deepEqual(cut.take("I found 38 photos"), []);
  assert.deepEqual(cut.take("I found 38 photos from April. Want me to"), [
    "I found 38 photos from April.",
  ]);
  assert.deepEqual(cut.take("I found 38 photos from April. Want me to make an album?"), []);
  assert.deepEqual(cut.take("I found 38 photos from April. Want me to make an album?", true), [
    "Want me to make an album?",
  ]);
});

test("decimals do not end a sentence, and very short pieces join the next", () => {
  assert.deepEqual(sentencesOf("Sure. It's 18.5 degrees and clear. No rain until Thursday.", "x"), [
    "Sure. It's 18.5 degrees and clear.",
    "No rain until Thursday.",
  ]);
});

test("pictures and files between sentences are skipped", () => {
  assert.deepEqual(
    sentencesOf("Here are a few.\n\nMEDIA:/a.jpg\nMEDIA:/b.jpg\n\nWant an album?", "x"),
    ["Here are a few.", "Want an album?"],
  );
});

test("a reply that is only code says nothing", () => {
  assert.deepEqual(sentencesOf("```\nnpm test\n```", "x"), []);
});
