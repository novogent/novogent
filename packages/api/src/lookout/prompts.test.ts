import assert from "node:assert/strict";
import { test } from "node:test";

import { checkPrompt, explainPrompt, readCheck, readExplanation } from "./prompts";

// What the lookout makes of a side answer: a note only in the asked form, nothing otherwise.

test("a check's answer holds a note with its explanation only in the asked form", () => {
  assert.deepEqual(
    readCheck(
      "learn: The report counts only paid orders\ntag: heads_up\nexplain:\n**Paid orders only**\nThe report leaves out refunds.",
    ),
    {
      learn: "The report counts only paid orders.",
      tag: "heads_up",
      title: "Paid orders only",
      explanation: "The report leaves out refunds.",
    },
  );
  assert.deepEqual(
    readCheck(
      "**learn:** Refunds post a day late.\n**tag:** know\n**explain:** **Refunds wait a day**\nThe bank settles them overnight.",
    ),
    {
      learn: "Refunds post a day late.",
      tag: "know",
      title: "Refunds wait a day",
      explanation: "The bank settles them overnight.",
    },
  );
  assert.equal(readCheck("learn: Refunds post a day late.\ntag: know"), null);
  assert.equal(readCheck("learn: none"), null);
  assert.equal(readCheck("I could not find anything worth a note."), null);
  assert.equal(
    readCheck(
      "learn: See https://example.test for the rules.\ntag: know\nexplain:\n**Rules**\nRead them.",
    ),
    null,
  );
});

test("an explanation needs its bold title and words after it", () => {
  assert.deepEqual(readExplanation("**Paid orders only.**\nThe report leaves out refunds."), {
    title: "Paid orders only",
    explanation: "The report leaves out refunds.",
  });
  assert.equal(readExplanation("The report leaves out refunds."), null);
  assert.equal(readExplanation("**Paid orders only**"), null);
});

test("the prompts name the person and keep what they know out", () => {
  const check = checkPrompt({
    name: "Deniz",
    language: "tr",
    known: ["Refunds post a day late."],
    offered: [],
    irrelevant: [],
  });
  assert.match(check, /^\[Novogent lookout check\]/);
  assert.match(check, /in Turkish/);
  assert.match(check, /at most 100 words after the title/);
  assert.match(check, /Deniz said they already know these[^\n]*\n- Refunds post a day late\./);
  const simpler = explainPrompt({
    name: "Deniz",
    language: "en",
    learn: "Refunds post a day late.",
    tag: "know",
    depth: "simpler",
    shown: "Refunds wait for the bank.",
  });
  assert.match(simpler, /at most 45 words/);
  assert.match(simpler, /Refunds wait for the bank\./);
});
