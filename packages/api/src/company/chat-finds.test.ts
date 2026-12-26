import assert from "node:assert/strict";
import { test } from "node:test";

import type { TranscriptRow } from "@novogent/hermes";

import { askedIn, headingsOf, linksOf, pagesOf } from "./chat-finds";

const row = (
  rowId: number,
  fields: Partial<TranscriptRow> & Pick<TranscriptRow, "role">,
): TranscriptRow => ({
  row_id: rowId,
  timestamp: rowId * 100,
  ...fields,
});

const pages: Record<string, { rows: TranscriptRow[]; nextCursor: string | null }> = {
  "": {
    rows: [
      row(5, { role: "user", text: "[Mert] And the second?" }),
      row(6, { role: "assistant", text: "It costs less." }),
      row(7, { role: "user", text: "Message from Main (@hermes): Ready" }),
      row(8, { role: "user", text: "[Deniz] Compare the offers\nin a table" }),
      row(9, { role: "assistant", text: "## Price\nLow\n```\n# not one\n```\n## Risk\nNone" }),
    ],
    nextCursor: "older",
  },
  older: { rows: [row(1, { role: "user", text: "[Deniz] Hello" })], nextCursor: null },
};
const bot = {
  history: async ({ cursor }: { cursor?: string } = {}) => pages[cursor ?? ""] ?? assert.fail(),
};
const deniz = { id: "person:deniz", name: "Deniz" };

test("a person's own messages come newest first with the headings of the reply, page after page", async () => {
  const mine = await askedIn(bot, { topic: null, asker: deniz, until: null });
  assert.deepEqual(
    mine.messages.map(({ rowId, headings }) => [rowId, headings]),
    [
      [
        8,
        [
          { rowId: 9, text: "Price" },
          { rowId: 9, text: "Risk" },
        ],
      ],
      [1, []],
    ],
  );
  assert.equal(mine.cursor, null);
  const everyone = await askedIn(bot, { topic: null, asker: null, until: null });
  assert.deepEqual(
    everyone.messages.map(({ rowId }) => rowId),
    [8, 5, 1],
  );
  const early = await askedIn(bot, { topic: null, asker: null, until: 500_000 });
  assert.deepEqual(
    early.messages.map(({ rowId }) => rowId),
    [1],
  );
});

test("a message's links are read once each, and code holds neither links nor headings", () => {
  assert.deepEqual(
    linksOf(
      "See [the **offer**](https://a.test/x_(1)) and https://b.test/y, again https://b.test/y.\n```\nhttps://c.test\n```",
    ),
    [{ url: "https://a.test/x_(1)", title: "the offer" }, { url: "https://b.test/y" }],
  );
  assert.deepEqual(headingsOf("Plain #1 words"), []);
});

test("the pages a step opened are read from its call, whose result no transcript holds", () => {
  const args = { urls: ["https://a.test", "https://a.test", "file:///etc/hosts"] };
  const step = { role: "tool", name: "web_extract", args } as const;
  assert.deepEqual(pagesOf(row(1, step)), ["https://a.test"]);
  const bridged = { calls: [{ name: "web_extract", arguments: args }] };
  assert.deepEqual(pagesOf(row(1, { ...step, name: "tool_call", args: bridged })), [
    "https://a.test",
  ]);
  assert.deepEqual(pagesOf(row(1, { ...step, name: "web_search" })), []);
  assert.deepEqual(pagesOf(row(1, { role: "tool", name: "web_extract" })), []);
});
