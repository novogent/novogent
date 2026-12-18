import assert from "node:assert/strict";
import { test } from "node:test";

import { changesFromMetadata, readInlineDiff } from "./changes.ts";

const E = String.fromCharCode(27);
const paint = (line: string) => `${E}[38;5;33m${line}${E}[0m`;

test("an edit preview gives each file with its added and removed lines", () => {
  const preview = [
    "Review the diff:",
    paint("a/notes/plan.md → b/notes/plan.md"),
    paint("@@ -1,3 +1,4 @@"),
    paint(" # Plan"),
    paint("-old line"),
    paint("+new line"),
    paint("+another"),
    paint("/dev/null → b/src/new.ts"),
    paint("+export const x = 1;"),
  ].join("\n");
  assert.deepEqual(readInlineDiff(preview), {
    files: [
      { path: "notes/plan.md", added: 2, removed: 1 },
      { path: "src/new.ts", added: 1, removed: 0 },
    ],
    more: false,
  });
  assert.deepEqual(
    changesFromMetadata({ tool_result_metadata: { inline_diff: preview, other: 1 } })?.files.length,
    2,
  );
});

test("a cut preview says so, and one that names no file gives nothing", () => {
  const cut = ["a/a.txt → b/a.txt", "+x", paint("… 40 more lines, 2 more files")].join("\n");
  assert.equal(readInlineDiff(cut)?.more, true);
  assert.equal(readInlineDiff("Review the diff:\n+orphan"), null);
  assert.equal(changesFromMetadata({ tool_result_metadata: {} }), null);
  assert.equal(changesFromMetadata(null), null);
});
