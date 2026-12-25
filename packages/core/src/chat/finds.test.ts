import assert from "node:assert/strict";
import { test } from "node:test";

import { foundLinks, questionBefore } from "./finds.ts";
import type { TimelineEntry } from "./timeline.ts";

test("an address said several times is one row at its newest message, and no unsafe one is offered", () => {
  const at = 100;
  assert.deepEqual(
    foundLinks([
      { url: "https://www.a.test/plan", rowId: 9, at },
      { url: "https://www.a.test/plan", title: "The plan", rowId: 4, at: 50 },
      { url: "https://b.test", rowId: 6, at },
      { url: "javascript:alert(1)", rowId: 7, at },
    ]),
    [
      {
        href: "https://www.a.test/plan",
        title: "The plan",
        host: "a.test",
        count: 2,
        rowId: 9,
        at,
      },
      { href: "https://b.test/", title: "b.test", host: "b.test", count: 1, rowId: 6, at },
    ],
  );
});

test("a reply leads to its question, and a routine's result to none", () => {
  const user = { kind: "user", id: "u", text: "Why?", at: 1, rowId: 3, attachments: [] } as const;
  const entries = [
    { ...user, attachments: [] },
    { kind: "time", id: "time-1", at: 2 },
    { kind: "turn", id: "t1", groups: [], live: false },
    { kind: "wake", id: "w", origin: "helpers", at: 3 },
    { kind: "turn", id: "t2", groups: [], live: false },
  ] as unknown as TimelineEntry[];
  assert.equal(questionBefore(entries, "t1"), 3);
  assert.equal(questionBefore(entries, "t2"), null);
});
