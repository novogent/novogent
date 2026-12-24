import assert from "node:assert/strict";
import { test } from "node:test";

import {
  SHORTCUT_GROUPS,
  SHORTCUT_KEYS,
  appShortcut,
  botNumber,
  isApplePlatform,
  keyCaps,
  keyHint,
  type KeyPress,
} from "./keys.ts";

const press = (key: string, held: Partial<Omit<KeyPress, "key">> = {}): KeyPress => ({
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  altGraph: false,
  ...held,
});

test("Apple devices use ⌘ and every other device Ctrl", () => {
  assert.equal(isApplePlatform("MacIntel"), true);
  assert.equal(isApplePlatform("iPhone"), true);
  assert.equal(isApplePlatform("macOS"), true);
  assert.equal(isApplePlatform("Win32"), false);
  assert.equal(isApplePlatform("Linux x86_64"), false);
  assert.equal(keyHint("mod+k", true), "⌘K");
  assert.equal(keyHint("mod+k", false), "Ctrl+K");
  assert.equal(keyHint("mod+shift+g", false), "Ctrl+Shift+G");
  assert.deepEqual(
    keyCaps("alt+up", true).map((cap) => cap.label),
    ["⌥", "↑"],
  );
  assert.deepEqual(
    keyCaps("up down", false).map((cap) => cap.name),
    ["up", "down"],
  );
});

test("the app-wide shortcuts answer to the platform's own modifier only", () => {
  assert.equal(appShortcut(press("k", { metaKey: true }), true), "palette");
  assert.equal(appShortcut(press("k", { ctrlKey: true }), true), null);
  assert.equal(appShortcut(press("K", { ctrlKey: true }), false), "palette");
  assert.equal(appShortcut(press("k", { metaKey: true }), false), null);
  assert.equal(appShortcut(press("n", { ctrlKey: true }), false), "newBot");
  assert.equal(appShortcut(press("/", { metaKey: true }), true), "shortcuts");
  // A layout that needs Shift for "/" still reaches the help.
  assert.equal(appShortcut(press("/", { ctrlKey: true, shiftKey: true }), false), "shortcuts");
  // B folds the Bot list, and with Shift the page rail; Shift turns the letter upper case.
  assert.equal(appShortcut(press("b", { metaKey: true }), true), "foldList");
  assert.equal(appShortcut(press("B", { ctrlKey: true, shiftKey: true }), false), "foldRail");
  assert.equal(appShortcut(press(".", { metaKey: true }), true), "hideColumns");
});

test("plain typing, AltGr characters and other combinations are left alone", () => {
  assert.equal(appShortcut(press("k"), false), null);
  assert.equal(appShortcut(press("/"), false), null);
  assert.equal(appShortcut(press("k", { ctrlKey: true, shiftKey: true }), false), null);
  assert.equal(appShortcut(press("n", { ctrlKey: true, altKey: true }), false), null);
  assert.equal(appShortcut(press("k", { ctrlKey: true, altGraph: true }), false), null);
  assert.equal(appShortcut(press("k", { ctrlKey: true, metaKey: true }), false), null);
});

test("the help lists every app-wide shortcut the matcher answers to", () => {
  const listed = SHORTCUT_GROUPS.flatMap((group) => group.items.flatMap((item) => item.keys));
  for (const combo of Object.values(SHORTCUT_KEYS)) assert.ok(listed.includes(combo), combo);
});

test("⌘ or Ctrl with a digit from 1 to 9 picks the Bot at that place, and nothing else does", () => {
  assert.equal(botNumber(press("3", { metaKey: true }), true), 3);
  assert.equal(botNumber(press("9", { ctrlKey: true }), false), 9);
  assert.equal(botNumber(press("0", { ctrlKey: true }), false), null);
  assert.equal(botNumber(press("3", { ctrlKey: true }), true), null);
  assert.equal(botNumber(press("3", { metaKey: true, shiftKey: true }), true), null);
});
