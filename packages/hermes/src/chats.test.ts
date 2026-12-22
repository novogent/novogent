import assert from "node:assert/strict";
import { test } from "node:test";

import { branchTitle, topicTitle, TopicTitleTaken } from "./chats";

test("a title Hermes would store as a main chat's is refused in any spelling; others are kept", () => {
  for (const title of [
    "bot  chat",
    "Bot Chat\u200b",
    "Private chat 0123456789abcdef",
    "P\u200brivate chat 0123456789abcdef",
    "Private\u0085chat 0123456789abcdef #2",
    "Group: 0123456789ab",
  ])
    assert.throws(() => topicTitle(title), TopicTitleTaken, title);
  assert.equal(topicTitle(" Private chat\nwith Ada "), "Private chat with Ada");
  assert.equal(topicTitle("Bot Chat ideas"), "Bot Chat ideas");
});

test("a branched topic is titled by its message's first line, cut at a word", () => {
  assert.equal(branchTitle("\n## Launch plan\nThe rest"), "Launch plan");
  const long = branchTitle(`${"word ".repeat(20)}end`);
  assert.ok(long.endsWith("…") && long.length <= 61, long);
  assert.ok(!long.slice(0, -1).endsWith(" "), "it ends on a whole word");
});
