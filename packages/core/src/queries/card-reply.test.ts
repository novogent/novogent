import assert from "node:assert/strict";
import { test } from "node:test";

import { cardReplyMessage, sourceLine, sourceList } from "./card-reply-text.ts";

test("sources in one line link where they have an address, and a name alone stays plain text", () => {
  assert.equal(
    sourceLine([
      { title: "Order [1042]", link: "https://shop.example.test/1042" },
      { title: "the *returns* page" },
    ]),
    "[Order \\[1042\\]](<https://shop.example.test/1042>), the \\*returns\\* page",
  );
});

test("a reply leads, then the card quoted with why and its sources, so the new topic knows the subject", () => {
  const message = cardReplyMessage(
    {
      title: "Answer the printer",
      body: "They ask for the cover.\nPay them today.",
      why: "They start tomorrow.",
      sources: [{ title: "Their mail [2]", link: "https://mail.example.test/1" }],
    },
    "Write them a yes",
    "About the card you raised:",
  );
  assert.equal(
    message,
    [
      "Write them a yes",
      "",
      "About the card you raised:",
      "",
      "> **Answer the printer**",
      ">",
      "> They ask for the cover.",
      "> Pay them today.",
      ">",
      "> They start tomorrow.",
      ">",
      "> - [Their mail \\[2\\]](<https://mail.example.test/1>)",
    ].join("\n"),
  );
});

test("a card without details sends only its title, and no empty list of sources", () => {
  const bare = { title: "Call back", body: "", why: null, sources: [] };
  assert.equal(cardReplyMessage(bare, "Later", "About:"), "Later\n\nAbout:\n\n> **Call back**");
  assert.equal(sourceList([]), "");
});
