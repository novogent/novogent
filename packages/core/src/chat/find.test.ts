import assert from "node:assert/strict";
import { test } from "node:test";

import { findHits, findIn, startHit, stepHit } from "./find.ts";

test("matching ignores case, accents and typographic quotes, and a line break is a space", () => {
  assert.deepEqual(findIn("Çalışma planı", "calisma"), [[0, 7]]);
  assert.deepEqual(findIn("It’s here", "it's"), [[0, 4]]);
  assert.deepEqual(findIn("one\ntwo", "one two"), [[0, 7]]);
  assert.deepEqual(findIn("Résumé résumé", "RESUME").length, 2);
  assert.deepEqual(findIn("anything", "   "), []);
});

test("offsets point into the original text", () => {
  const text = "Café au lait";
  const [hit] = findIn(text, "au");
  assert.ok(hit);
  assert.equal(text.slice(hit[0], hit[1]), "au");
});

test("navigation starts at the message being read and wraps both ways", () => {
  const entries = [
    { id: "a", text: "plan one" },
    { id: "b", text: "nothing" },
    { id: "c", text: "plan two, plan three" },
  ];
  const hits = findHits(entries, "plan");
  assert.equal(hits.length, 3);
  const order = ["a", "b", "c"];
  assert.equal(startHit(hits, order, "b"), 0, "the last match at or before the message read");
  assert.equal(startHit(hits, order, null), 2, "the newest without a position");
  assert.equal(stepHit(3, 0, "previous"), 2);
  assert.equal(stepHit(3, 2, "next"), 0);
  assert.equal(stepHit(0, -1, "next"), -1);
});
