import assert from "node:assert/strict";
import { test } from "node:test";

import { matchingThings, splitThings, type AtThing } from "./named-things.ts";
import { withQuotes } from "./quotes.ts";

const named = (kind: "topic" | "card" | "file", id: string, text: string) => ({
  id: `q-${id}`,
  text,
  note: "",
  from: null,
  thing: { kind, id, botId: "bot-1" },
});

test("a message names things by id after its words, and reads back as both", () => {
  const sent = withQuotes(
    [named("topic", "s1", 'The "Lisbon" trip'), named("file", "notes/plan.md", "plan.md")],
    "As we said in Lisbon",
  );
  assert.match(sent, /^As we said in Lisbon\n\nNamed in this message:/);
  assert.deepEqual(splitThings(sent), {
    text: "As we said in Lisbon",
    things: [
      { kind: "topic", id: "s1", botId: "bot-1", label: 'The "Lisbon" trip' },
      { kind: "file", id: "notes/plan.md", botId: "bot-1", label: "plan.md" },
    ],
  });
});

test("words that only look like the part stay words", () => {
  assert.equal(splitThings("Named in this message:\n\n- the shop"), null);
  assert.equal(splitThings("As we said in Lisbon"), null);
});

test("the list matches the start of any word, the latest first", () => {
  const thing = (id: string, label: string, at: number): AtThing => ({
    kind: "topic",
    id,
    botId: "bot-1",
    label,
    at,
  });
  const things = [
    thing("a", "Trip to Lisbon", 1),
    thing("b", "Lisbon hotel", 2),
    thing("c", "Oslo", 3),
  ];
  assert.deepEqual(
    matchingThings("lis", things).map(({ id }) => id),
    ["b", "a"],
  );
  assert.deepEqual(matchingThings("xy", things), []);
});
