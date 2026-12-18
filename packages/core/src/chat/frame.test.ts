import assert from "node:assert/strict";
import { test } from "node:test";

import { FRAME_COLORS, frameHead, framed, frameScript, readFrameMessage } from "./frame.ts";

test("a page's document carries the theme in its head and data a script cannot break out of", () => {
  const colors = Object.fromEntries(Object.keys(FRAME_COLORS).map((name) => [name, "red"]));
  const head = frameHead({
    scheme: "dark",
    colors: colors as Parameters<typeof frameHead>[0]["colors"],
    font: "Inter",
  });
  const page = framed(
    "<html><head><title>x</title></head><body>hi</body></html>",
    head +
      frameScript({
        host: { token: "t", maxLength: 500 },
        locale: "tr",
        data: { name: "</script><b>" },
      }),
  );
  assert.match(page, /^<html><head><meta charset="utf-8">/);
  assert.match(page, /color-scheme:dark;--background:red;/);
  assert.equal(page.match(/<\/script>/g)?.length, 1);
  assert.match(page, /\\u003c\/script>\\u003cb>/);
});

test("the bridge's messages are read from a frame's object or a web view's string, and nothing else", () => {
  assert.deepEqual(readFrameMessage({ type: "novogent:height", token: "t", height: 320 }), {
    type: "novogent:height",
    token: "t",
    height: 320,
  });
  assert.deepEqual(
    readFrameMessage(JSON.stringify({ type: "novogent:send", token: "t", id: 2, prompt: "Next" })),
    { type: "novogent:send", token: "t", id: 2, prompt: "Next" },
  );
  assert.equal(readFrameMessage({ type: "novogent:send", token: "t", prompt: "no id" }), null);
  assert.equal(readFrameMessage("not json"), null);
});
