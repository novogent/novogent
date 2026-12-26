import assert from "node:assert/strict";
import { test } from "node:test";

import { writtenOut } from "./written-out.ts";

test("text a person could not see is written out", () => {
  assert.equal(writtenOut("pay\u200b now"), "pay\\u200b now");
  assert.equal(writtenOut("\u{E0041}"), "\\udb40\\udc41");
  assert.equal(writtenOut("rm \u202Etxt.x"), "rm \\u202etxt.x");
  assert.equal(writtenOut("a\uFE0F\u{E0100}\u3164"), "a\\ufe0f\\udb40\\udd00\\u3164");
  assert.equal(writtenOut("safe\rrm\x1b[8m"), "safe\\u000drm\\u001b[8m");
});

test("text a person sees whole stays as it is", () => {
  // A health worker with a skin tone, joined and with the picture selector.
  const worker = String.fromCodePoint(0x1f469, 0x1f3fd, 0x200d, 0x2695, 0xfe0f);
  const seen = `Günaydın, مرحبا\r\n\tcost: 5\n${worker}`;
  assert.equal(writtenOut(seen), seen);
});
