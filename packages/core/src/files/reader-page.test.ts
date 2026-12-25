import assert from "node:assert/strict";
import { test } from "node:test";

import { FRAME_COLORS } from "@novogent/tokens/page";

import type { FrameTheme } from "../chat/frame.ts";
import { readWordMessage, wordPage } from "./reader-page.ts";

const theme: FrameTheme = {
  scheme: "light",
  colors: Object.fromEntries(
    Object.keys(FRAME_COLORS).map((name) => [name, "red"]),
  ) as FrameTheme["colors"],
};

test("a Word document runs no script, and with marking only Novogent's own", () => {
  const plain = wordPage("<p>Terms</p><script>alert(1)</script>", theme);
  assert.doesNotMatch(plain, /script-src|nonce/);
  const marked = wordPage("<p>Terms</p><script>alert(1)</script>", theme, "a1b2");
  assert.match(marked, /default-src 'none'[^"]*script-src 'nonce-a1b2'"/);
  assert.equal(marked.match(/<script nonce="a1b2">/g)?.length, 1);
});

test("a message from a Word document's frame is read only with its token and in its shape", () => {
  const picked = { text: "Terms", start: 0, end: 5, x: 1, y: 2, w: 3, h: 4 };
  const message = { type: "novogent:picked", token: "a1b2", picked };
  assert.deepEqual(readWordMessage(message, "a1b2"), message);
  assert.equal(readWordMessage(message, "other"), null);
  assert.equal(readWordMessage({ ...message, picked: { ...picked, x: "1" } }, "a1b2"), null);
});
