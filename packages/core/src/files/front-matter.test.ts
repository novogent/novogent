import assert from "node:assert/strict";
import { test } from "node:test";

import { splitFrontMatter } from "./front-matter.ts";

test("a file that opens with front matter gives its fields and the body after it", () => {
  const { front, body } = splitFrontMatter(
    '---\ntitle: "Q3 revenue"\nstatus: draft\nsource: https://example.test/q3\n---\n\n# Revenue\n',
  );
  assert.deepEqual(front?.fields, [
    { name: "title", value: "Q3 revenue" },
    { name: "status", value: "draft" },
    { name: "source", value: "https://example.test/q3" },
  ]);
  assert.equal(body, "\n# Revenue\n");
});

test("a block with a list keeps its YAML, and a rule with no closing fence is body", () => {
  const listed = splitFrontMatter("---\ntags:\n  - sales\n---\nText");
  assert.equal(listed.front?.fields, null);
  assert.equal(listed.front?.yaml, "tags:\n  - sales");
  assert.equal(listed.body, "Text");
  const rule = "---\n\nJust a rule and a paragraph.\n";
  assert.deepEqual(splitFrontMatter(rule), { front: null, body: rule });
});
