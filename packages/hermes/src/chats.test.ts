import assert from "node:assert/strict";
import { test } from "node:test";

import { branchTitle } from "./chats";

test("a branched topic is titled by its message's first line, cut at a word", () => {
  assert.equal(branchTitle("\n## Launch plan\nThe rest"), "Launch plan");
  const long = branchTitle(`${"word ".repeat(20)}end`);
  assert.ok(long.endsWith("…") && long.length <= 61, long);
  assert.ok(!long.slice(0, -1).endsWith(" "), "it ends on a whole word");
});
