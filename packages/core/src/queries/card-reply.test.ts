import assert from "node:assert/strict";
import { test } from "node:test";

import { cardReplyMessage, sourceList } from "./card-reply.ts";

test("a reply leads, then the card with why and its sources, so the new topic knows the subject", () => {
  const message = cardReplyMessage(
    {
      title: "Answer the printer",
      body: "They ask for the cover.",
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
      "About the card you raised:\n**Answer the printer**",
      "They ask for the cover.",
      "They start tomorrow.",
      "- [Their mail \\[2\\]](<https://mail.example.test/1>)",
    ].join("\n\n"),
  );
});

test("a card without details sends only its title, and no empty list of sources", () => {
  const bare = { title: "Call back", body: "", why: null, sources: [] };
  assert.equal(cardReplyMessage(bare, "Later", "About:"), "Later\n\nAbout:\n**Call back**");
  assert.equal(sourceList([]), "");
});
