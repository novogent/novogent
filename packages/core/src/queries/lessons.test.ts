import assert from "node:assert/strict";
import { test } from "node:test";

import { differenceParts } from "./lesson-difference.ts";

const same = (text: string) => ({ is: "same" as const, text });

test("a changed line keeps its neighbours, and the rest is counted", () => {
  const added = { is: "added" as const, text: "Ask for the order number." };
  const lines = ["a", "b", "c", "d"].map(same);
  assert.deepEqual(differenceParts([...lines, added, same("e")], 1), [
    { kind: "same", count: 3 },
    { kind: "line", line: same("d") },
    { kind: "line", line: added },
    { kind: "line", line: same("e") },
  ]);
  assert.deepEqual(differenceParts(lines), [{ kind: "same", count: 4 }]);
});
