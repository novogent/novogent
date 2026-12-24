import assert from "node:assert/strict";
import { test } from "node:test";

import { withHermesValue } from "./hermes-flag";

test("a bare --hermes asks for Hermes's update, last or before another option", () => {
  assert.deepEqual(withHermesValue(["update", "--hermes"]), ["update", "--hermes=update"]);
  assert.deepEqual(withHermesValue(["update", "--hermes", "--yes"]), [
    "update",
    "--hermes=update",
    "--yes",
  ]);
});

test("a --hermes with its value stays as it was typed", () => {
  const typed = ["onboard", "--hermes", "existing", "--yes"];
  assert.deepEqual(withHermesValue(typed), typed);
});
