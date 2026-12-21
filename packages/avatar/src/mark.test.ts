import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { APP_ICON, NOVOGENT_MARK, oklchHex } from "@novogent/tokens";

import { MARK_PATHS } from "./mark.ts";

const paths = [MARK_PATHS.body, MARK_PATHS.ball];
const hex = ({ l, c, h }: { l: number; c: number; h: number }) => oklchHex(l, c, h);

test("the mark uses only the commands the rasterizer reads, inside its 64 box", () => {
  for (const d of paths) {
    assert.match(d, /^[MLCZ\d.\s-]+$/);
    for (const value of d.match(/-?\d*\.?\d+/g) ?? []) {
      assert.ok(Number(value) >= 0 && Number(value) <= 64, `${value} is inside the box`);
    }
  }
  // The head and its two eyes, which the even-odd fill cuts out of it.
  assert.equal(MARK_PATHS.body.split("M").length - 1, 3);
});

// The web app serves its icons as files (the PWA icons are generated from app-icon.svg), which
// `pnpm --filter web icon` writes; this holds them to the drawing and colours above.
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
