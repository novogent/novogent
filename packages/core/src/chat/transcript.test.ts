import assert from "node:assert/strict";
import { test } from "node:test";

import type { TimelineEntry } from "./timeline.ts";
import { chatMarkdown, exportFileName } from "./transcript.ts";

test("the export file is named after the title, cut at a word to 83 characters", () => {
  assert.equal(exportFileName("Ada - Main chat", "md"), "Ada - Main chat.md");
  assert.equal(exportFileName("  /:*  ", "html"), "Chat.html");
  const long = `${"word ".repeat(30)}end`;
  const name = exportFileName(long, "json");
  assert.ok(name.length - 5 <= 83);
  assert.ok(name.endsWith("word.json"), "never cuts inside a word");
  assert.equal(exportFileName("a/b", "md"), "a b.md");
});

test("the Markdown names who spoke and leaves steps out", () => {
  const entries: TimelineEntry[] = [
    {
      kind: "user",
      id: "1",
      text: "Plan my week",
      at: 0,
      rowId: 1,
      attachments: [{ kind: "file", name: "a.pdf", path: "/x/a.pdf" }],
    },
    {
      kind: "turn",
      id: "t",
      live: false,
      groups: [
        { kind: "work", id: "w", steps: [], reasoning: "hmm", live: false, images: [] },
        { kind: "text", id: "2", text: "Here it is.", rowId: 2, streaming: false },
      ],
      plan: null,
      links: [],
      status: null,
      startedAt: 1,
      endedAt: 2,
    },
  ];
  const md = chatMarkdown(entries, {
    title: "Chat with Ada",
    you: "You",
    bot: "Ada",
    when: () => "Today 10:00",
    attachment: (name) => `Attached: ${name}`,
  });
  assert.equal(
    md,
    "# Chat with Ada\n\n**You** · Today 10:00\n\nPlan my week\n\n- Attached: a.pdf\n\n**Ada** · Today 10:00\n\nHere it is.\n",
  );
});

test("the Markdown lists the files a reply handed over, even with no words", () => {
  const entries: TimelineEntry[] = [
    {
      kind: "turn",
      id: "t",
      live: false,
      groups: [
        {
          kind: "text",
          id: "2",
          text: "",
          files: [{ kind: "image", name: "q3.png", path: "/c/q3.png", size: 3 }],
          rowId: 2,
          streaming: false,
        },
      ],
      plan: null,
      links: [],
      status: null,
      startedAt: null,
      endedAt: 2,
    },
  ];
  const md = chatMarkdown(entries, {
    title: "Chat",
    you: "You",
    bot: "Ada",
    when: () => "",
    attachment: (name) => `Attached: ${name}`,
  });
  assert.equal(md, "# Chat\n\n**Ada**\n\n- Attached: q3.png\n");
});
