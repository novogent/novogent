import assert from "node:assert/strict";
import { test } from "node:test";

import type { ShareAsk } from "@novogent/api/schemas/memory-shares";

import { shareCardView } from "./shares.ts";
import { stepEvent } from "./steps.ts";

const waiting: ShareAsk = {
  state: "waiting",
  revision: "d096388a-24aa-4ca2-bd56-1c118254fb24",
  text: "The warehouse is at Dock 4 now.",
  memory: "company",
  until: null,
  replaces: null,
  decides: false,
};

test("the card asks until its person answered, and then says what became of the sentence", () => {
  assert.equal(shareCardView(undefined, null).kind, "hidden");
  const asked = shareCardView(waiting, null);
  assert.ok(asked.kind === "ask" && asked.text === waiting.text);
  assert.deepEqual(shareCardView(waiting, "shared"), { kind: "answered", outcome: "shared" });
  // An owner took it back after the answer given here.
  assert.deepEqual(shareCardView({ state: "answered", outcome: "removed" }, "shared"), {
    kind: "answered",
    outcome: "removed",
  });
});

test("only a question that was asked shows its card", () => {
  const step = { id: "call-1", tool: "memory_share", args: {} };
  assert.deepEqual(stepEvent({ ...step, status: "done" }), {
    event: "share",
    title: null,
    call: "call-1",
  });
  assert.equal(stepEvent({ ...step, status: "failed" }), null);
});
