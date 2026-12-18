import assert from "node:assert/strict";
import { test } from "node:test";

import type { Bot } from "@novogent/api/schemas/bots";

import { ARRIVAL_FACES, arrivalLayout, arrivals, cappedCount, namesLine } from "./words.ts";

const bot = (id: string, name: string): Bot => ({
  id,
  name,
  description: "",
  hue: null,
  template: null,
  section: null,
  model: null,
  isDefault: id === "default",
  avatar: { body: "round", eyes: "pill", head: null, face: null, neck: null, color: null },
  image: null,
});

test("up to three names are named in full", () => {
  assert.deepEqual(namesLine(["Ada"]), { names: ["Ada"], more: 0 });
  assert.deepEqual(namesLine(["Ada", "Bora"]), { names: ["Ada", "Bora"], more: 0 });
  assert.deepEqual(namesLine(["Ada", "Bora", "Cem"]), { names: ["Ada", "Bora", "Cem"], more: 0 });
});

test("past three, two names and how many more", () => {
  assert.deepEqual(namesLine(["Ada", "Bora", "Cem", "Defne", "Ece"]), {
    names: ["Ada", "Bora"],
    more: 3,
  });
  assert.deepEqual(
    namesLine(["Ada", "Bora"], 6),
    { names: ["Ada", "Bora"], more: 4 },
    "the total counts Bots whose names are not loaded",
  );
});

test("counts past 99 read as 100+", () => {
  assert.deepEqual(cappedCount(0), { count: 0, capped: false });
  assert.deepEqual(cappedCount(99), { count: 99, capped: false });
  assert.deepEqual(cappedCount(100), { count: 100, capped: true });
  assert.deepEqual(cappedCount(2400), { count: 100, capped: true });
});

test("the arriving Bots keep the server's order and skip one the list lacks", () => {
  const order = [
    { id: "default", chats: 0 },
    { id: "bora", chats: 5 },
    { id: "gone", chats: 1 },
    { id: "ada", chats: 2 },
  ];
  const list = [bot("ada", "Ada"), bot("default", "Atlas"), bot("bora", "Bora")];
  assert.deepEqual(
    arrivals(order, list).map((b) => b.name),
    ["Atlas", "Bora", "Ada"],
  );
});

test("the main Bot sits in the middle and lands last; the outermost land first", () => {
  assert.deepEqual(arrivalLayout(1), { slots: [0], landing: [0] });
  assert.deepEqual(arrivalLayout(3), { slots: [1, 0, 2], landing: [1, 2, 0] });
  const six = arrivalLayout(6);
  assert.deepEqual(six.slots, [3, 2, 4, 1, 5, 0]);
  assert.equal(six.landing.at(-1), 0);
  assert.deepEqual(six.landing, [5, 3, 4, 1, 2, 0]);
  assert.equal(arrivalLayout(40).slots.length, ARRIVAL_FACES, "the rest are a +N");
  assert.deepEqual(arrivalLayout(0), { slots: [], landing: [] });
});
