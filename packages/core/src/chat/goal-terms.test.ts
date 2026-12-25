import assert from "node:assert/strict";
import { test } from "node:test";

import { goalLine } from "./goal-terms.ts";

const none = { done: "", doNot: "", within: "", stopIf: "" };

test("changed terms set the goal again, one line for each that says something", () => {
  assert.equal(
    goalLine("Put the page online", {
      ...none,
      done: "The page answers.\nIt has a photo.",
      stopIf: "it costs money",
    }),
    "-- Put the page online\nverify: The page answers. It has a photo.\nstop when: it costs money",
  );
});

test("a title is never read as a term of its own", () => {
  assert.equal(goalLine("Scope: only the shop", none), "-- Scope - only the shop");
  const plain = "Put https://shop.example online by 18:00";
  assert.equal(goalLine(plain, none), `-- ${plain}`);
});
