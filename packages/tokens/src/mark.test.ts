import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { NOVOGENT_MARK } from "./index.ts";

const oklch = ({ l, c, h }: { l: number; c: number; h: number }) => `oklch(${l} ${c} ${h})`;

test("tokens.css paints the ball in the highlight's lime, darkened on a light ground", () => {
  const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");
  assert.ok(css.includes(`--ng-highlight: ${oklch(NOVOGENT_MARK.lime)};`));
  assert.ok(css.includes(`--ng-highlight-ink: ${oklch(NOVOGENT_MARK.tileInk)};`));
  assert.ok(css.includes(`--ng-mark: ${oklch(NOVOGENT_MARK.limeOnLight)};`));
  // Both dark blocks: the system's dark scheme and a dark theme chosen in the app.
  assert.equal(css.split("--ng-mark: var(--ng-highlight);").length - 1, 2);
});
