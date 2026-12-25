import assert from "node:assert/strict";
import { test } from "node:test";

import { answeredCard, cardQuestions } from "./card-questions.ts";

test("a reason with numbered questions and choices becomes a form, and its answers one comment", () => {
  const read = cardQuestions(
    [
      "The page is ready except for two things.",
      "",
      "1. Which header colour?",
      "- Blue (recommended)",
      "- Green",
      "",
      "2. Yayın ne zaman?",
      "- Bugün",
      "- Yarın",
      "- Pazartesi",
    ].join("\n"),
  );
  assert.ok(read);
  assert.equal(read.intro, "The page is ready except for two things.");
  assert.deepEqual(read.questions, [
    {
      id: "q1",
      text: "Which header colour?",
      choices: ["Blue", "Green"],
      multiple: false,
      recommended: 0,
    },
    {
      id: "q2",
      text: "Yayın ne zaman?",
      choices: ["Bugün", "Yarın", "Pazartesi"],
      multiple: false,
    },
  ]);
  assert.equal(
    answeredCard(read.questions, { q1: "Green", q2: " Next month " }),
    "1. Which header colour?\nGreen\n\n2. Yayın ne zaman?\nNext month",
  );
});

test("any other reason stays the text it is", () => {
  assert.equal(cardQuestions(null), null);
  assert.equal(cardQuestions("Which way should I go?"), null);
  assert.equal(cardQuestions("1. I read the brief.\n- twice\n- slowly\n2. Then I stopped."), null);
  assert.equal(cardQuestions("1. Blue or green?\n- Blue"), null, "one choice is no choice");
  const five = [1, 2, 3, 4, 5].map((n) => `${n}. Is it ${n}?\n- Yes\n- No`).join("\n");
  assert.equal(cardQuestions(five), null);
});
