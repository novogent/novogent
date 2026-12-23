import assert from "node:assert/strict";
import { test } from "node:test";

import {
  markdownReport,
  openingLine,
  parseMarkdown,
  plainText,
  readableLine,
  readableText,
  safeHref,
  tableCsv,
  tableMarkdown,
} from "./markdown.ts";

test("a reply's report names its previews, the HTML shown as text and the pictures shown as links", () => {
  const reply = [
    '::preview{file="board.html"}',
    "",
    '<div class="card">Totals</div>',
    "",
    "Use `<span>` and fill in <profile>. ![Logo](https://example.com/logo.png) ![](/served.png)",
    "",
    "<details><summary>More</summary>",
    "",
    "<b>bold</b>",
    "</details>",
    "",
    "```html",
    "<table></table>",
    "```",
  ].join("\n");
  assert.deepEqual(markdownReport(reply), {
    previews: ["board.html"],
    html: ["<div>", "<b>"],
    pictures: ["https://example.com/logo.png", "/served.png"],
    widgets: [],
    views: [],
  });
  assert.deepEqual(markdownReport("All **done**."), {
    previews: [],
    html: [],
    pictures: [],
    widgets: [],
    views: [],
  });
});

test("raw HTML stays text, and only web and mail links open", () => {
  const tree = parseMarkdown(
    "<script>alert(1)</script>\n\nSee [docs](https://example.com) and [x](javascript:alert(1))",
  );
  assert.equal(tree[0]?.t, "p");
  const first = tree[0];
  assert.ok(first?.t === "p" && first.c.every((node) => node.t === "text"));
  const links = JSON.stringify(tree[1]);
  assert.match(links, /"href":"https:\/\/example.com\/"/);
  assert.match(links, /"href":null/);
  assert.equal(safeHref("mailto:ada@example.com"), "mailto:ada@example.com");
  assert.equal(safeHref("data:text/html,hi"), null);
  assert.equal(safeHref("/relative"), null);
});

test("code blocks, tables, task lists and single line breaks", () => {
  const tree = parseMarkdown(
    "line one\nline two\n\n```ts\nconst a = 1;\n```\n\n| A | B |\n| :-- | --: |\n| 1 | 2 |\n\n- [x] done\n- [ ] open",
  );
  assert.deepEqual(
    tree.map((block) => block.t),
    ["p", "code", "table", "list"],
  );
  const para = tree[0];
  assert.ok(
    para?.t === "p" && para.c.some((node) => node.t === "br"),
    "a single newline stays a break",
  );
  const code = tree[1];
  assert.ok(code?.t === "code" && code.lang === "ts" && code.v === "const a = 1;");
  const table = tree[2];
  assert.ok(table?.t === "table" && table.align[0] === "left" && table.align[1] === "right");
  const list = tree[3];
  assert.ok(
    list?.t === "list" && list.items[0]?.checked === true && list.items[1]?.checked === false,
  );
});

test("a remote image becomes a link and is never loaded", () => {
  const tree = parseMarkdown("![chart](https://example.com/c.png)");
  assert.match(JSON.stringify(tree), /"t":"link","href":"https:\/\/example.com\/c.png"/);
});

test("plain text keeps link text and code, not addresses or fences", () => {
  const text = plainText(
    parseMarkdown("Read [the guide](https://example.com/guide)\n\n```\nnpm test\n```"),
  );
  assert.equal(text, "Read the guide\n\nnpm test");
});

test("maths, a diagram and a preview line become their own nodes, and prices stay text", () => {
  const tree = parseMarkdown(
    'Energy is $E = mc^2$ and \\(a+b\\).\n\n$$\n\\int_0^1 x\\,dx\n$$\n\n```mermaid\ngraph TD; A-->B\n```\n\nThe chart:\n::preview{file="charts/sales.html" height="480"}\n\nIt costs $5 and $10.',
  );
  assert.deepEqual(
    tree.map((block) => block.t),
    ["p", "math", "diagram", "p", "preview", "p"],
  );
  const first = tree[0];
  assert.ok(first?.t === "p");
  assert.deepEqual(
    first.c.filter((node) => node.t === "math"),
    [
      { t: "math", v: "E = mc^2", display: false },
      { t: "math", v: "a+b", display: false },
    ],
  );
  assert.deepEqual(tree[1], { t: "math", v: "\\int_0^1 x\\,dx" });
  assert.deepEqual(tree[4], { t: "preview", file: "charts/sales.html", height: 480 });
  assert.deepEqual(parseMarkdown("::preview{file=board.html height=300}"), [
    { t: "preview", file: "board.html", height: 300 },
  ]);
  const price = tree[5];
  assert.ok(price?.t === "p" && price.c.every((node) => node.t === "text"));
  assert.equal(plainText(tree).includes("graph TD"), true);
});

test("a preview line without a file and maths inside code stay as written", () => {
  const tree = parseMarkdown('::preview{height="200"}\n\n`$x$` and\n\n```\n$$y$$\n```');
  assert.deepEqual(
    tree.map((block) => block.t),
    ["p", "p", "code"],
  );
  const inline = tree[1];
  assert.ok(inline?.t === "p" && inline.c[0]?.t === "code" && inline.c[0].v === "$x$");
});

test("a table copies as Markdown with its alignment, and as CSV of the words it shows", () => {
  const [table] = parseMarkdown(
    [
      "| Name | Price | Note |",
      "| :--- | ---: | --- |",
      "| **Tea**, green | `3` \\| 4 | [Shop](https://example.com/) |",
      '| Coffee | 5 | "best" [x](javascript:alert(1)) |',
    ].join("\n"),
  );
  assert.ok(table?.t === "table");
  assert.equal(
    tableMarkdown(table),
    [
      "| Name | Price | Note |",
      "| :--- | ---: | --- |",
      "| **Tea**, green | `3` \\| 4 | [Shop](https://example.com/) |",
      '| Coffee | 5 | "best" x |',
    ].join("\n"),
  );
  assert.equal(
    tableCsv(table),
    ["Name,Price,Note", '"Tea, green",3 | 4,Shop', 'Coffee,5,"""best"" x"'].join("\r\n"),
  );
});

test("a link to an app page opens in the app, and alone on a line it is a card", () => {
  const botId = "b~0123456789abcdef0123456789abcdef";
  const tree = parseMarkdown(
    `Turn it on in [model settings](/settings/models/).\n\n[Ada's memory](/bots/${botId}/memory)\n\n[x](/settings/nowhere) [y](/admin) [z](/bots/ada/memory)`,
  );
  const first = tree[0];
  assert.ok(first?.t === "p");
  const link = first.c.find((node) => node.t === "link");
  assert.deepEqual(link?.t === "link" ? [link.href, link.page] : null, [
    null,
    { path: "/settings/models", kind: "settings-models", botId: null },
  ]);
  assert.deepEqual(tree[1], {
    t: "page",
    page: { path: `/bots/${botId}/memory`, kind: "bot-memory", botId },
    c: [{ t: "text", v: "Ada's memory" }],
  });
  const last = tree[2];
  assert.ok(
    last?.t === "p" && last.c.every((node) => node.t !== "link" || (!node.page && !node.href)),
    "an address that is no app page opens nothing",
  );
});

test("a GitHub alert is a callout, and any other quote stays a quote", () => {
  const tree = parseMarkdown("> [!WARNING]\n> Rent is due Friday.\n\n> [!SOON]\n> Not an alert");
  assert.deepEqual(tree[0], {
    t: "callout",
    kind: "warning",
    c: [{ t: "p", c: [{ t: "text", v: "Rent is due Friday." }] }],
  });
  assert.equal(tree[1]?.t, "quote");
});

test("a details block folds its body under its summary, even before it is closed", () => {
  const [fold, after] = parseMarkdown(
    "<details>\n<summary>The **long** part</summary>\n\nFirst.\n\n- a\n</details>\n\nAfter.",
  );
  assert.ok(fold?.t === "details" && !fold.open);
  assert.deepEqual(
    fold.c.map((block) => block.t),
    ["p", "list"],
  );
  assert.deepEqual(after, { t: "p", c: [{ t: "text", v: "After." }] });
  const [streaming] = parseMarkdown("<details open><summary>Open</summary>\nstill coming");
  assert.ok(
    streaming?.t === "details" && streaming.open && plainText(streaming.c) === "still coming",
  );
});

test("footnotes are numbered as first cited and follow the reply; an undefined one stays text", () => {
  const tree = parseMarkdown(
    "Rose[^src] and fell[^x].\n\n[^src]: The [Q3 report](https://example.com/q3).",
  );
  const [para, notes] = tree;
  assert.ok(para?.t === "p");
  assert.deepEqual(
    para.c.filter((node) => node.t === "note" || (node.t === "text" && node.v === "[^x]")),
    [
      { t: "note", n: 1 },
      { t: "text", v: "[^x]" },
    ],
  );
  assert.ok(notes?.t === "notes" && notes.items.length === 1 && notes.items[0]?.n === 1);
  assert.equal(readableText("Rose[^a].\n\n[^a]: Source"), "Rose.");
});

test("a preview line reads a table flattened onto one line as words, and keeps a pipe in prose", () => {
  const flat = "Against the goals: | Goal | Target | |---|:--:| | MRR | 30,000 |";
  assert.equal(readableLine(flat), "Against the goals: Goal Target MRR 30,000");
  assert.equal(readableLine("Pick A | B, then ship."), "Pick A | B, then ship.");
});

test("a preview line drops the marks a cut left open, and keeps a lone star in prose", () => {
  assert.equal(
    readableLine("In our leads. **Added to `records/le"),
    "In our leads. Added to records/le",
  );
  assert.equal(readableLine("Price is 5 * 3, **bold** kept."), "Price is 5 * 3, bold kept.");
});

test("a preview line leaves out a live page's call, cut or beside words", () => {
  assert.equal(readableLine('::preview{file="/srv/work/bots/lumos-night'), "");
  assert.equal(
    readableLine('Here it is. ::preview{file="a.html"} Two left.'),
    "Here it is. Two left.",
  );
});

test("a report's opening line is its first paragraph as words, a list counting as one", () => {
  const report =
    "## Summary\n\nRevenue **reached** 86 % of the [target](https://example.test).\n\nMore.";
  assert.equal(openingLine(report), "Revenue reached 86 % of the target.");
  assert.equal(
    openingLine("- Learned `one` thing\n- And another"),
    "Learned one thing And another",
  );
  assert.equal(openingLine("# Title\n\n```\nlog\n```\n\n| a | b |\n| - | - |"), "");
});

test("text made of marks, deep nesting or blocks that never close is read in bounded time and stays text", () => {
  const started = performance.now();
  for (const source of [
    "*a_".repeat(20_000),
    "[".repeat(60_000),
    "$".repeat(60_000),
    "\n$$ x$$ y".repeat(7_000),
    "\n::view{".repeat(8_000),
  ])
    assert.equal(plainText(parseMarkdown(source)).length > 0, true, source.slice(0, 9));
  for (const source of [">".repeat(4_000), "- ".repeat(3_000), "<details>\n".repeat(3_000)])
    assert.ok(parseMarkdown(`${source}deep`).length > 0);
  // Read without a limit, the first of these alone takes over ten seconds.
  assert.ok(performance.now() - started < 10_000);
  assert.deepEqual(parseMarkdown(`${"*a_".repeat(20_000)}\nend`).at(-1), {
    t: "p",
    c: [{ t: "text", v: "*a_".repeat(20_000) }, { t: "br" }, { t: "text", v: "end" }],
  });
});

test("paragraphs ended by a fence or a rule do not each look through the formulas left open behind them", () => {
  const started = performance.now();
  for (const [ended, open, times] of [
    ["a\n```\n```\n", "$$x\n", 2_000],
    ["a\n```\n```\n", "$$x\n", 4_000],
    ["a\n***\n", "\\[x\n", 3_000],
  ] as const)
    assert.equal(parseMarkdown(ended.repeat(times) + open.repeat(times)).length, times * 2 + 1);
  // Looking from each paragraph again, the second of these alone takes over a minute.
  assert.ok(performance.now() - started < 5_000);
});

test("a long ordinary reply keeps its formatting, and a formula or widget still ends a paragraph", () => {
  const long = parseMarkdown(
    "Some **bold** and `code` with a [link](https://a.example).\n\n".repeat(2_000),
  );
  assert.equal(long.length, 2_000);
  const last = long.at(-1);
  assert.ok(last?.t === "p" && last.c.some((node) => node.t === "strong"));
  assert.deepEqual(
    parseMarkdown("Total\n$$\nx^2\n$$\nthen\n\\[y\\]\n$$ open").map((block) => block.t),
    ["p", "math", "p", "math", "p"],
  );
  const nested = parseMarkdown("> - a\n>   - b\n>     > **c**");
  assert.equal(plainText(nested), "a\n\nb\n\nc");
});

test("a picture whose address the server took out to hand over leaves nothing behind", () => {
  const [para] = parseMarkdown("See ![chart]() and ![web](https://example.com/a.png)");
  assert.ok(para?.t === "p");
  assert.deepEqual(
    para.c.map((node) => node.t),
    ["text", "text", "link"],
  );
});
