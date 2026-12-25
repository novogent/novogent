import assert from "node:assert/strict";
import { test } from "node:test";

import type { MemoryStanding } from "../schemas/missing-parts";
import { MemorySilence } from "./silence";

test("an outage is told once and ends by itself when memory answers again", async () => {
  let answers = false;
  let now = 1_000;
  const silence = new MemorySilence(
    async () => answers,
    () => now,
  );
  const heard: MemoryStanding[] = [];
  silence.subscribe("ada", (standing) => heard.push(standing));
  silence.recalled("ada", false);
  now = 2_000;
  silence.recalled("bora", false);
  await silence.look();
  assert.deepEqual(heard, [{ since: 1_000, lost: null }]);
  assert.equal(silence.missed("ada", 500), true);
  assert.equal(silence.missed("ada", 1_500), null);
  answers = true;
  await silence.look();
  assert.deepEqual(heard.at(-1), { since: null, lost: null });
  assert.equal(silence.missed("ada", 500), false);
});

test("a turn taken in time is not lost; one the provider gave up is told to its Bot alone", async () => {
  let now = 0;
  const silence = new MemorySilence(
    async () => true,
    () => now,
  );
  silence.brought("ada", "kept", false);
  silence.brought("ada", "kept", true);
  silence.brought("bora", "dropped", false);
  now = 15 * 60_000;
  await silence.look();
  assert.equal(silence.standing("ada").lost, null);
  assert.equal(silence.standing("bora").lost, now);
});
