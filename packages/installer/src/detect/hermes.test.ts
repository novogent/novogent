import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import { test } from "node:test";

import { hermesHomeRoot } from "./hermes.ts";

test("a named profile's HERMES_HOME names the root that holds every agent", () => {
  const root = resolve("/srv/hermes");
  assert.equal(hermesHomeRoot({ HERMES_HOME: join(root, "profiles", "ada") }), root);
  assert.equal(hermesHomeRoot({ HERMES_HOME: root }), root);
});

test("an unset HERMES_HOME names no root", () => {
  assert.equal(hermesHomeRoot({}), null);
  assert.equal(hermesHomeRoot({ HERMES_HOME: "" }), null);
});
