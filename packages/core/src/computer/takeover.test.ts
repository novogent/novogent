import assert from "node:assert/strict";
import { test } from "node:test";

import type { AvailableComputer } from "@novogent/api/schemas/computer";

import { takeoverState } from "./takeover.ts";

const computer: AvailableComputer = {
  availability: "available",
  supported: true,
  installed: true,
  running: true,
  control: "bot",
  since: null,
  reason: "",
  ask: null,
  blocker: null,
  size: { width: 1440, height: 900 },
  missing: [],
  placement: "gateway",
  memoryAvailableMb: 4096,
  canSetUp: false,
  setup: null,
};
const waiting = { status: "pending" as const, choice: null, settledBy: null };
const person = (name: string) => ({ kind: "person" as const, id: "u1", name });

test("a waiting request offers the take over while the Bot has its computer on", () => {
  assert.deepEqual(takeoverState(undefined, computer), { kind: "loading" });
  assert.deepEqual(takeoverState(waiting, undefined), { kind: "loading" });
  assert.deepEqual(takeoverState(waiting, computer), { kind: "waiting" });
});

test("an off computer is turned on first, and one that cannot start says so", () => {
  assert.deepEqual(takeoverState(waiting, { ...computer, running: false }), {
    kind: "off",
    blocked: false,
  });
  assert.deepEqual(takeoverState(waiting, { ...computer, running: false, blocker: "low memory" }), {
    kind: "off",
    blocked: true,
  });
  assert.deepEqual(takeoverState(waiting, { availability: "unavailable" }), {
    kind: "unavailable",
  });
  assert.deepEqual(takeoverState(waiting, { ...computer, installed: false }), {
    kind: "unavailable",
  });
});

test("who has the computer: this person anywhere, or someone else, named when they took it for it", () => {
  assert.deepEqual(takeoverState(waiting, { ...computer, control: "you" }), { kind: "yours" });
  assert.deepEqual(takeoverState(waiting, { ...computer, control: "you-elsewhere" }), {
    kind: "yours",
  });
  assert.deepEqual(takeoverState(waiting, { ...computer, control: "someone" }), {
    kind: "someone",
    name: null,
  });
  const ask = { id: "d1", step: "Sign in", detail: null, at: 1, takenBy: "Deniz" };
  assert.deepEqual(takeoverState(waiting, { ...computer, control: "someone", ask }), {
    kind: "someone",
    name: "Deniz",
  });
});

test("a settled request says it was handed back or declined, and by whom, whatever the computer does", () => {
  assert.deepEqual(
    takeoverState({ status: "settled", choice: "done", settledBy: person("Deniz") }, undefined),
    { kind: "handed-back", by: "Deniz" },
  );
  assert.deepEqual(
    takeoverState(
      { status: "settled", choice: "declined", settledBy: person("Deniz") },
      { ...computer, running: false },
    ),
    { kind: "declined", by: "Deniz" },
  );
});
