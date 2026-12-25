import assert from "node:assert/strict";
import { test } from "node:test";

import { answerDrafts, readableAnswer, withFiles, type KeptAnswer } from "./answer-drafts.ts";

const answer = (key: string, text: string, at = 1): KeptAnswer => ({
  key,
  title: "Which cover?",
  botId: "ada",
  topic: null,
  words: { text },
  files: {},
  text,
  at,
});

test("an answer with a picture names its path to the Bot and its name to the person", () => {
  const sent = withFiles("This one.", ["attachments/cover.png"]);
  assert.equal(sent, "This one.\n\nAttached file in the working folder: attachments/cover.png");
  assert.equal(readableAnswer(sent), "This one.\n\ncover.png");
  assert.equal(readableAnswer(withFiles("", ["attachments/cover.png"])), "cover.png");
  assert.equal(withFiles("Only words.", []), "Only words.");
});

function deviceStorage() {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
}

test("an unsent answer outlives the page under its own question, and leaves once sent", () => {
  const storage = deviceStorage();
  const drafts = answerDrafts(storage, () => 2);
  let told = 0;
  drafts.subscribe(() => (told += 1));
  drafts.write(answer("card:a:1", "The blue one"));
  drafts.write(answer("card:a:2", "Tomorrow"));
  assert.equal(told, 2);
  const again = answerDrafts(storage, () => 2);
  assert.deepEqual(
    again.list().map(({ key, text }) => [key, text]),
    [
      ["card:a:2", "Tomorrow"],
      ["card:a:1", "The blue one"],
    ],
  );
  assert.equal(again.list(), again.list(), "the same list until one changes");

  const release = again.hold("card:a:2");
  assert.deepEqual(
    again.list().map(({ key }) => key),
    ["card:a:1"],
  );
  again.drop("card:a:2");
  release();
  assert.equal(again.list().length, 1);
  again.write(answer("card:a:1", "  "));
  assert.deepEqual(again.list(), []);
});

test("storage that refuses keeps the answer for the visit, and an old answer goes", () => {
  const refuse = () => {
    throw new Error("refused");
  };
  const drafts = answerDrafts(
    { getItem: refuse, setItem: refuse, removeItem: refuse },
    () => 40 * 86_400_000,
  );
  drafts.write(answer("ask:ada:1", "Yes", 39 * 86_400_000));
  assert.equal(drafts.list().length, 1);
  drafts.write(answer("ask:ada:2", "Old", 1));
  assert.deepEqual(
    drafts.list().map(({ key }) => key),
    ["ask:ada:1"],
  );
});
