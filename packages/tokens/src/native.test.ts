import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { nativeCss } from "../scripts/native-css.mts";

const committed = readFileSync(new URL("./native.css", import.meta.url), "utf8");

test("the phone's theme is the one tokens.css gives", () => {
  assert.equal(
    committed,
    nativeCss(),
    "run `pnpm --filter @novogent/tokens native` and commit what it writes",
  );
});

test("no value is left for the phone to work out", () => {
  assert.doesNotMatch(committed, /var\(|calc\(|color-mix\(|oklch\(|rem\b|NaN/);
});
