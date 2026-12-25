import assert from "node:assert/strict";
import { test } from "node:test";

import { followVersion, sameVersion } from "./versions.ts";

const first = { at: 1000, size: 10 };
const second = { at: 9000, size: 12 };
const open = { shown: first, opened: true, updatedAt: null };
const reading = { looked: true, inPlace: true, held: false, now: 9500 };

test("text a person reads takes a newer version by itself and says so", () => {
  assert.deepEqual(followVersion(open, second, reading), {
    shown: second,
    opened: true,
    updatedAt: 9500,
  });
});

test("a commented file, and one that would jump, keep the version they show", () => {
  assert.equal(followVersion(open, second, { ...reading, held: true }), open);
  assert.equal(followVersion(open, second, { ...reading, inPlace: false }), open);
});

test("a file opened from an old listing starts on its newest version without a word", () => {
  const opening = { ...open, opened: false };
  assert.deepEqual(followVersion(opening, second, { ...reading, inPlace: false }), {
    shown: second,
    opened: true,
    updatedAt: null,
  });
});

test("a time rounded another way is the same version", () => {
  assert.ok(sameVersion(first, { at: 1001, size: 10 }));
  assert.ok(!sameVersion(first, { at: 1000, size: 11 }));
});
