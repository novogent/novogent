import assert from "node:assert/strict";
import { test } from "node:test";

import { VIEW_LIMIT, viewerOf } from "./viewer.ts";

test("a file of slides opens in its own reader, up to what the server draws", () => {
  assert.deepEqual(
    ["Plan.PPTX", "old.ppt", "talk.odp"].map((name) => viewerOf(name)),
    ["slides", "slides", "slides"],
  );
  assert.equal(VIEW_LIMIT.slides, 50 * 1024 * 1024);
});

test("a presentation nothing on the server draws has no reader", () => {
  assert.equal(viewerOf("talk.key"), "other");
});
