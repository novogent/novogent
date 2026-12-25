import assert from "node:assert/strict";
import { test } from "node:test";

import { documentText } from "./document-text";

const none = async () => null;

test("links, tables and the folder's pictures stay, under the title", async () => {
  const table = "| Shop | Sales |\n| --- | --- |\n| Kadıköy | 12 |";
  const { text, leftOut } = await documentText(
    `See [the plan](https://example.com/plan) and https://example.com/raw.\n\n${table}\n\n![Chart](img/chart.png)`,
    "Weekly report",
    async (target) => (target === "img/chart.png" ? "picture-1.png" : null),
  );
  assert.equal(
    text,
    `# Weekly report\n\nSee [the plan](https://example.com/plan) and https://example.com/raw.\n\n${table}\n\n![Chart](picture-1.png)\n`,
  );
  assert.deepEqual(leftOut, { pictures: 0, drawings: 0 });
});

test("what a Word file cannot hold is rewritten or counted, never left to be refused", async () => {
  const { text, leftOut } = await documentText(
    [
      "# Report",
      "",
      "![Web](https://example.com/a.png) ![Gone](gone.png) [Mail](mailto:ada@example.com)",
      "A claim [3] and a note[^1], [by name][site], [a page](/company/goals).",
      '::metric{label="Sales" value="12" unit="USD" delta="+3%"}',
      "```mermaid",
      "pie",
      "```",
      "```js",
      "[x](y)",
      "```",
      "",
      "[^1]: the shop's own books",
      "[site]: https://example.com",
    ].join("\n"),
    "Report",
    none,
  );
  assert.equal(
    text,
    [
      "# Report",
      "",
      "[Web](https://example.com/a.png) Gone Mail (ada@example.com)",
      "A claim `[3]` and a note`[1]`, [by name](https://example.com), a page.",
      "- **Sales:** 12 USD (+3%)",
      "```js",
      "[x](y)",
      "```",
      "",
      "",
      "`[1]` the shop's own books",
      "",
    ].join("\n"),
  );
  assert.deepEqual(leftOut, { pictures: 1, drawings: 1 });
});

test("a link on inline code to a file stays as its words, and one to the web stays a link", async () => {
  const { text } = await documentText(
    "# Notes\n\nSee [`src/app.ts`](src/app.ts) and [the `run` page](https://example.com/run).",
    "Notes",
    none,
  );
  assert.equal(text, "# Notes\n\nSee src/app.ts and [the run page](https://example.com/run).\n");
});

test("front matter is left out, and words between two rules are not", async () => {
  assert.equal(
    (await documentText("---\ntitle: Week 3\n---\n# Report\n", "Report", none)).text,
    "# Report\n",
  );
  const ruled = "---\n\nRead this first.\n\n---\n\nThe rest.";
  assert.equal((await documentText(ruled, "Report", none)).text, `# Report\n\n${ruled}\n`);
});

test("a citation keeps pointing to a source the text lists", async () => {
  const cited = "# Report\n\nA claim [1].\n\n## Sources\n\n[1] https://example.com — Shop\n";
  assert.equal((await documentText(cited, "Report", none)).text, cited);
});
