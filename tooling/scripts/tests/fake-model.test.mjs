import assert from "node:assert/strict";
import { test } from "node:test";

import { decide } from "../../../scripts/dev/fake-model.mjs";

const reply = (content) =>
  decide({ messages: [{ role: "user", content }], tools: [{ function: { name: "clarify" } }] });

function delivery(name, result) {
  return [
    `Cronjob Response: ${name}`,
    "(job_id: 123)",
    "-------------",
    "",
    result,
    "",
    `To stop or manage this job, send me a new message (e.g. "stop reminder ${name}").`,
  ].join("\n");
}

test("the next message after consecutive deliveries keeps its full text and ignores old scenarios", () => {
  const first = delivery("Digest", "First line\n\nSecond line [[scenario: question]]");
  const second = delivery("Review", "Another result");
  const prompt = "Check the total.\n\n$E=mc^2$\n\nMore detail.";
  assert.equal(reply(`${first}\n\n${second}\n\n[Owner] ${prompt}`).text, `Fake reply: ${prompt}`);
});

test("the current scenario also wins when Hermes emits adjacent text blocks", () => {
  const move = reply([
    { type: "text", text: delivery("Digest", "[[helper]]") },
    { type: "text", text: "[Owner] Choose a cover [[scenario: question]]" },
  ]);
  assert.equal(move.tool, "clarify");
});

test("a marker in a recalled fact does not play in place of the person's", () => {
  const recalled = '<memory-context>\n- "Fridays [[scenario: recall x]]"\n</memory-context>';
  assert.equal(reply(`Choose a cover [[scenario: question]]\n\n${recalled}`).tool, "clarify");
});

test("standalone, quoted and incomplete deliveries remain part of the prompt", () => {
  const note = delivery("Digest", "Done");
  for (const prompt of [
    note,
    `Quote:\n\n${note}\n\nNext`,
    note.replace("stop reminder Digest", "stop reminder Other") + "\n\nNext",
  ])
    assert.equal(reply(prompt).text, `Fake reply: ${prompt}`);
});
