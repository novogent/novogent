import assert from "node:assert/strict";
import { test } from "node:test";

import { changedSystems, raised } from "./native-version.mts";

const known = { version: 4, fingerprints: { ios: "a", android: "b" } };

test("an unchanged native part keeps its version", () => {
  assert.deepEqual(changedSystems(known, { ios: "a", android: "b" }), []);
  assert.equal(raised(known, { ios: "a", android: "b" }), known);
});

test("a change on one system is named, and takes the next version once", () => {
  const now = { ios: "a", android: "c" };
  assert.deepEqual(changedSystems(known, now), ["android"]);
  const next = raised(known, now);
  assert.deepEqual(next, { version: 5, fingerprints: now });
  assert.equal(raised(next, now), next);
});
