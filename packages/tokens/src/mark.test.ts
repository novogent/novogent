import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { NOVOGENT_MARK, oklchHex } from "./index.ts";

const paths = [NOVOGENT_MARK.body, NOVOGENT_MARK.stem, NOVOGENT_MARK.ball];
const hex = ({ l, c, h }: { l: number; c: number; h: number }) => oklchHex(l, c, h);

test("the mark's paths use only the commands the desktop shell rasterizes", () => {
  for (const d of paths) assert.match(d, /^[MLCZ\d.\s-]+$/);
});

test("tokens.css paints the ball in the mark's violet", () => {
  const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");
  const { l, c, h } = NOVOGENT_MARK.accent;
  assert.ok(css.includes(`--ng-mark: oklch(${l} ${c} ${h});`));
});

// The web app serves its icons as files (the PWA icons are generated from app-icon.svg), which
// cannot import the paths; this holds them to the drawing and colours above.
test("the web app's icon files draw the mark", () => {
  for (const name of ["logo.svg", "app-icon.svg"]) {
    const file = new URL(`../../../apps/web/public/${name}`, import.meta.url);
    const svg = readFileSync(file, "utf8");
    for (const d of paths) assert.ok(svg.includes(`d="${d}"`), `${name} draws ${d.slice(0, 16)}`);
    assert.ok(svg.includes(hex(NOVOGENT_MARK.accent)), `${name} paints the ball`);
    assert.ok(svg.includes(hex(NOVOGENT_MARK.tile)), `${name} paints the ink`);
  }
});
