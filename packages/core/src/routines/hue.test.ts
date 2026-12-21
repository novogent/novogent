import assert from "node:assert/strict";
import { test } from "node:test";

import { routineHue } from "./hue.ts";

test("a routine keeps one colour, never the red of a failed run", () => {
  assert.equal(routineHue("Stock watch"), routineHue(" Stock watch "));
  const hues = new Set(Array.from({ length: 200 }, (_, i) => routineHue(`Routine ${i}`)));
  assert.deepEqual([...hues].toSorted(), [1, 2, 3, 4, 5, 6, 7]);
});
