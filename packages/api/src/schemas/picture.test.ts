import assert from "node:assert/strict";
import { test } from "node:test";

import { BOT_PICTURE, isPicture, MARK_PICTURE } from "./picture.ts";

// A 1 px PNG, as a client sends a picture after drawing it at 128 px.
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

test("a PNG, JPEG or WebP data URL whose bytes are of its kind is a picture", () => {
  assert.equal(isPicture(PNG), true);
});

test("an SVG, a PNG that is not one, a remote address and an oversize picture are refused", () => {
  const svg = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg"/>')}`;
  const fake = `data:image/png;base64,${btoa("<script>alert(1)</script>")}`;
  // A PNG's signature, then zero bytes up to just past the largest picture.
  const big = `data:image/png;base64,iVBORw0KGgoAAAAA${"A".repeat(Math.ceil(MARK_PICTURE.maxBytes / 3) * 4)}`;
  for (const value of [svg, fake, "https://example.test/face.png", big])
    assert.equal(isPicture(value), false, value.slice(0, 40));
  assert.equal(isPicture(big, BOT_PICTURE), true, "a Bot's picture may be larger");
});
