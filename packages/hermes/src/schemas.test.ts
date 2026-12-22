import assert from "node:assert/strict";
import { test } from "node:test";

import { turnAdmission, turnInput } from "./schemas";

const entry = (input: string, generation: number, more: { automation?: boolean } = {}) => ({
  admission_id: `a-${input}`,
  status: "started",
  input_id: input,
  execution_generation: generation,
  ...more,
});

test("messages Hermes runs as one turn name it by the person's earliest message", () => {
  assert.equal(
    turnInput([entry("result", 4, { automation: true }), entry("first", 4), entry("second", 4)]),
    "first",
  );
  // Hermes stops the turn by the admission it runs for, the earliest, whoever sent it.
  assert.equal(
    turnAdmission([entry("result", 4, { automation: true }), entry("first", 4)]),
    "a-result",
  );
});

test("a turn joined from one person's messages is theirs, and from two people's is nobody's", () => {
  const first = entry("person:u1/a", 4);
  assert.equal(turnInput([first, entry("person:u1/b", 4)]), "person:u1/a");
  assert.equal(turnInput([first, entry("person:u2/b", 4)]), null);
  assert.equal(turnInput([first, entry("unsigned", 4)]), null);
});

test("a teammate's delivery names the turn it runs alone, and nothing else Hermes started does", () => {
  const id = "0123456789abcdef".repeat(2);
  const own = { automation: true };
  // Hermes's `message_agent` makes ids of 64 characters.
  for (const name of [`bot:${id}`, `bot:${id}:retry`, `bot:${id}${id}`, `bot:${id}${id}:retry`])
    assert.equal(turnInput([entry(name, 4, own)]), name);
  assert.equal(turnInput([entry(`relay-${id}`, 4)]), `relay-${id}`);
  assert.equal(turnInput([entry(`relay-${id}`, 4), entry("second", 4)]), null);
  assert.equal(turnInput([entry(`bot:${id}`, 4, own), entry("result", 4, own)]), null);
  assert.equal(turnInput([entry(`relay-${id}${id}`, 4, own)]), null);
  assert.equal(turnInput([entry(`bot:${id}ab`, 4, own)]), null);
});

test("entries of two turns, or a turn no person started, name no one", () => {
  assert.equal(turnInput([entry("first", 4), entry("other", 5)]), null);
  assert.equal(turnAdmission([entry("first", 4), entry("other", 5)]), null);
  assert.equal(turnInput([entry("result", 4, { automation: true })]), null);
});
