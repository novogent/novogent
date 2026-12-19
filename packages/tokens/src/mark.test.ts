import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { APP_ICON, NOVOGENT_MARK, oklchHex } from "./index.ts";

const paths = [NOVOGENT_MARK.body, NOVOGENT_MARK.stem, NOVOGENT_MARK.ball];
const hex = ({ l, c, h }: { l: number; c: number; h: number }) => oklchHex(l, c, h);
const oklch = ({ l, c, h }: { l: number; c: number; h: number }) => `oklch(${l} ${c} ${h})`;

test("the mark's paths use only the commands the desktop shell rasterizes", () => {
  for (const d of paths) assert.match(d, /^[MLCZ\d.\s-]+$/);
});

test("tokens.css paints the ball in the highlight's lime, darkened on a light ground", () => {
  const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");
  assert.ok(css.includes(`--ng-highlight: ${oklch(NOVOGENT_MARK.lime)};`));
  assert.ok(css.includes(`--ng-highlight-ink: ${oklch(NOVOGENT_MARK.tileInk)};`));
  assert.ok(css.includes(`--ng-mark: ${oklch(NOVOGENT_MARK.limeOnLight)};`));
  // Both dark blocks: the system's dark scheme and a dark theme chosen in the app.
  assert.equal(css.split("--ng-mark: var(--ng-highlight);").length - 1, 2);
});

// The web app serves its icons as files (the PWA icons are generated from app-icon.svg), which
// cannot import the paths; this holds them to the drawing and colours above.
test("the web app's icon files draw the mark", () => {
  const read = (name: string) =>
    readFileSync(new URL(`../../../apps/web/public/${name}`, import.meta.url), "utf8");
  for (const name of ["logo.svg", "app-icon.svg"]) {
    const svg = read(name);
    for (const d of paths) assert.ok(svg.includes(`d="${d}"`), `${name} draws ${d.slice(0, 16)}`);
  }
  const logo = read("logo.svg");
  assert.ok(logo.includes(hex(NOVOGENT_MARK.limeOnLight)), "the logo's ball on a light ground");
  assert.ok(logo.includes(hex(NOVOGENT_MARK.lime)), "the logo's ball on a dark ground");
  const icon = read("app-icon.svg");
  const round = (n: number) => Math.round(n * 1e4) / 1e4;
  const radius = round(APP_ICON.radius * 64);
  assert.ok(icon.includes(`rx="${radius}" fill="${hex(NOVOGENT_MARK.lime)}"`), "the lime tile");
  const inset = round(APP_ICON.inset * 64);
  const scale = round(1 - 2 * APP_ICON.inset);
  assert.ok(
    icon.includes(
      `translate(${inset} ${inset}) scale(${scale})" fill="${hex(NOVOGENT_MARK.tileInk)}"`,
    ),
    "the mark in the tile's ink",
  );
});
