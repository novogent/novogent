import assert from "node:assert/strict";
import { test } from "node:test";

import { keepLacked, knownMenu, menuStep, placeMenuGroup, placeMenuPage } from "./menu.ts";

const layout = [
  { title: null, items: ["a", "b", "c"] },
  { title: "One", items: ["d"] },
  { title: "Two", items: [] },
];
const items = (groups: readonly { items: string[] }[]) => groups.map((group) => group.items);

test("a page moves within its group, to another, from More and back", () => {
  assert.deepEqual(items(placeMenuPage(layout, "a", { group: 0, before: "c" })), [
    ["b", "a", "c"],
    ["d"],
    [],
  ]);
  assert.deepEqual(items(placeMenuPage(layout, "c", { group: 1, before: "d" })), [
    ["a", "b"],
    ["c", "d"],
    [],
  ]);
  assert.deepEqual(items(placeMenuPage(layout, "x", { group: 2, before: null })), [
    ["a", "b", "c"],
    ["d"],
    ["x"],
  ]);
  assert.deepEqual(items(placeMenuPage(layout, "d", null)), [["a", "b", "c"], [], []]);
});

test("a drop that changes nothing gives back the same layout", () => {
  for (const before of ["b", "c"])
    assert.equal(placeMenuPage(layout, "b", { group: 0, before }), layout);
  assert.equal(placeMenuPage(layout, "x", null), layout);
  assert.equal(placeMenuPage(layout, "a", { group: 9, before: null }), layout);
  assert.equal(placeMenuGroup(layout, 1, 2), layout);
  assert.equal(placeMenuGroup(layout, 0, 2), layout);
  assert.equal(placeMenuGroup(layout, 2, 0), layout);
});

test("groups change places under the main menu", () => {
  const titles = (groups: readonly { title: string | null }[]) => groups.map(({ title }) => title);
  assert.deepEqual(titles(placeMenuGroup(layout, 1, 3)), [null, "Two", "One"]);
  assert.deepEqual(titles(placeMenuGroup(layout, 2, 1)), [null, "Two", "One"]);
});

test("a step crosses into the next group and stops at the ends", () => {
  const walk = (id: string, step: "up" | "down") => {
    const spot = menuStep(layout, id, step);
    return spot && items(placeMenuPage(layout, id, spot));
  };
  assert.deepEqual(walk("a", "down"), [["b", "a", "c"], ["d"], []]);
  assert.deepEqual(walk("c", "down"), [["a", "b"], ["c", "d"], []]);
  assert.deepEqual(walk("d", "up"), [["a", "b", "c", "d"], [], []]);
  assert.equal(walk("a", "up"), null);
  assert.equal(menuStep([{ items: ["a"] }], "a", "down"), null);
});

test("a page this client lacks stays in its group, or in the main one when that is gone", () => {
  const known = new Set(["a", "b", "c"]);
  const edited = knownMenu(
    layout.map((group, key) => ({ ...group, key })),
    known,
  );
  assert.deepEqual(items(keepLacked(edited, layout, ["d"])), [["a", "b", "c"], ["d"], []]);
  assert.deepEqual(items(keepLacked(edited.toSpliced(1, 1), layout, ["d"])), [
    ["a", "b", "c", "d"],
    [],
  ]);
});

test("items the person cannot open leave the layout", () => {
  assert.deepEqual(items(knownMenu(layout, new Set(["b", "d"]))), [["b"], ["d"], []]);
});
