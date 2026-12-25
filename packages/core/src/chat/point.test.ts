import assert from "node:assert/strict";
import { test } from "node:test";

import { NOT_POINTING, pointed, type PointReport, type PointState } from "./point.ts";

const part = { selector: "h1", role: "heading" as const, words: "Orders" };
const chosen: PointReport = { type: "novogent:pointed", part };
const said = (on: boolean): PointReport => ({ type: "novogent:pointing", on });

test("a page the person points at answers, and the part they chose is held until it ends", () => {
  const asking: PointState = { mode: "asking", part: null };
  const on = pointed(asking, said(true));
  assert.deepEqual(on, { mode: "on", part: null });
  assert.deepEqual(pointed(on, chosen), { mode: "on", part });
  assert.deepEqual(pointed(pointed(on, chosen), said(false)), NOT_POINTING);
});

test("a page nobody points at neither starts pointing nor chooses a part", () => {
  const silent: PointState = { mode: "silent", part: null };
  for (const state of [NOT_POINTING, silent]) {
    assert.equal(pointed(state, said(true)), state);
    assert.equal(pointed(state, chosen), state);
    assert.equal(pointed(state, said(false)), state);
  }
});
