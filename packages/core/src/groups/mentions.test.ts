import assert from "node:assert/strict";
import { test } from "node:test";

import {
  activeMention,
  addressed,
  insertMention,
  mentionOptions,
  mentionRanges,
  mentionWord,
  outgoingText,
  toHandles,
  toNames,
  unmention,
} from "./mentions.ts";

const members = [
  { id: "default", name: "Ada", handle: "ada" },
  { id: "bora", name: "Bora", handle: "bora" },
  { id: "desk", name: "Research Desk", handle: "research-desk" },
];

test("typed names become handles on the way out and names on the way back", () => {
  assert.equal(toHandles("@Bora, thoughts? @ada too", members), "@bora, thoughts? @ada too");
  assert.equal(toNames("@bora, thoughts? @ada too", members), "@Bora, thoughts? @Ada too");
  // The longest name wins, so a name with a space is one mention.
  assert.equal(toHandles("Ask @Research Desk now", members), "Ask @research-desk now");
  assert.equal(toNames("(@research-desk)", members), "(@Research Desk)");
});

test("a shared name cannot broadcast or change the member chosen by handle", () => {
  const first = { id: "one", name: "Analyst", handle: "ada" };
  const second = { id: "two", name: "Analyst", handle: "bora" };
  const team = [first, second];
  assert.equal(mentionWord(second, team), "bora");
  assert.equal(outgoingText("@Analyst please check", team), null);
  assert.deepEqual(addressed("@Analyst", team), { everyone: false, ids: [] });
  assert.equal(
    outgoingText("> @Analyst\n@bora please check", team),
    "> Analyst\n@bora please check",
  );
  assert.equal(toNames("@ada and @bora", team), "@ada and @bora");
  assert.deepEqual(addressed("@bora", team), { everyone: false, ids: ["two"] });
});

test("a display name cannot displace another member's handle or the whole group", () => {
  const first = { id: "one", name: "Everyone", handle: "ada" };
  const second = { id: "two", name: "Ada", handle: "bora" };
  const team = [first, second];
  assert.equal(mentionWord(first, team), "ada");
  assert.equal(mentionWord(second, team), "bora");
  assert.deepEqual(addressed("@ada", team), { everyone: false, ids: ["one"] });
  assert.equal(toNames("@bora", team), "@bora");
});

test("e-mail addresses and unknown handles stay as written", () => {
  assert.equal(
    toHandles("Write to me@bora.example or @someone", members),
    "Write to me@bora.example or @someone",
  );
  assert.deepEqual(mentionRanges("me@bora", members), []);
  assert.equal(toHandles("@Boramir is not Bora", members), "@Boramir is not Bora");
});

test("only the person's own words address anyone; quoted lines and code lose their @", () => {
  assert.equal(unmention("Ask @Ada about it, @everyone", members), "Ask Ada about it, everyone");
  const sent = outgoingText("> Ask @Ada about the trams.\n\n@Bora which stop?", members);
  assert.equal(sent, "> Ask Ada about the trams.\n\n@bora which stop?");
  assert.deepEqual(addressed("> Ask @Ada about it\n\n@Bora which stop?", members), {
    everyone: false,
    ids: ["bora"],
  });
  assert.equal(outgoingText("Run `@ada build` for me", members), "Run `ada build` for me");
});

test("nobody named, or everyone named, addresses the whole group", () => {
  const all = members.map((member) => member.id);
  assert.deepEqual(addressed("Hello there", members), { everyone: true, ids: all });
  assert.deepEqual(addressed("@everyone and @Bora", members), { everyone: true, ids: all });
  assert.deepEqual(addressed("@Bora and @ada", members), {
    everyone: false,
    ids: ["default", "bora"],
  });
});

test("the @ picker reads what is typed before the caret and offers everyone first", () => {
  assert.deepEqual(activeMention("Hi @Bo", 6), { start: 3, query: "Bo" });
  assert.equal(activeMention("me@bo", 5), null);
  assert.deepEqual(
    mentionOptions("", members).map((option) =>
      option.kind === "everyone" ? "everyone" : option.member.id,
    ),
    ["everyone", "default", "bora", "desk"],
  );
  assert.deepEqual(
    mentionOptions("re", members).map((option) =>
      option.kind === "everyone" ? "everyone" : option.member.id,
    ),
    ["desk"],
  );
  assert.deepEqual(insertMention("Hi @Bo", { start: 3, caret: 6 }, "Bora"), {
    text: "Hi @Bora ",
    caret: 9,
  });
});
