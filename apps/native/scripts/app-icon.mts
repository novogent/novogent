/**
 * Writes the phone app's icons into assets/images from Novogent's mark (`MARK_PATHS` in
 * packages/avatar, its colours and `APP_ICON` in packages/tokens), drawn by the same `rasterize`
 * the desktop shell uses, so every platform shows one icon. app.json names the files; run
 * `pnpm --filter native icon` after the mark or its colours change, and commit the files it writes.
 */
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { markShapes, rasterize, type RasterLayer, type Rgb } from "@novogent/avatar";
import { png } from "@novogent/avatar/png";
import { APP_ICON, NOVOGENT_MARK, oklchHex, type Oklch } from "@novogent/tokens";

const images = resolve(dirname(fileURLToPath(import.meta.url)), "../assets/images");

function rgb({ l, c, h }: Oklch): Rgb {
  const hex = oklchHex(l, c, h);
  return [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as unknown as Rgb;
}

const LIME = rgb(NOVOGENT_MARK.lime);
const INK = rgb(NOVOGENT_MARK.tileInk);
const WHITE: Rgb = [255, 255, 255];

/** The mark, ball included, in one colour, its 64 box set in by `inset` of the square from `from` to `to`. */
function mark(color: Rgb, from: number, to: number, inset = APP_ICON.inset): RasterLayer {
  const side = to - from;
  const { ink, ball } = markShapes(from + inset * side, to - inset * side);
  return { color, shapes: [...ink, ...ball] };
}

/** The lime tile from `from` to `to`, with corners rounded by `radius` of its side. */
function tile(from: number, to: number, radius: number): RasterLayer {
  return { color: LIME, shapes: [{ kind: "tile", from, to, r: radius }] };
}

/**
 * Android shows the middle 72 of an adaptive icon's 108 units and keeps 66 inside every mask, so
 * the mark sits where it sits on the other platforms' tile when the visible middle is the tile.
 */
const ADAPTIVE = { from: 18 / 108, to: 90 / 108 };

/**
 * The splash icon: Android 12 and later masks it to a circle two thirds of the image wide, and a
 * tile 0.54 of the image wide fits inside it with its corners.
 */
const SPLASH = { from: 0.23, to: 0.77 };

const files: Record<string, { size: number; layers: RasterLayer[] }> = {
  // iOS masks the square itself and refuses transparent pixels, so the lime fills it.
  "icon.png": { size: 1024, layers: [tile(0, 1, 0), mark(INK, 0, 1)] },
  // The system lays a dark icon over its own dark ground, so only the mark is drawn, in lime.
  "ios-dark.png": { size: 1024, layers: [mark(LIME, 0, 1)] },
  // On Android the lime is the adaptive icon's background colour in app.json.
  "android-icon-foreground.png": {
    size: 1024,
    layers: [mark(INK, ADAPTIVE.from, ADAPTIVE.to)],
  },
  // Android 13 and later tints the monochrome layer by its alpha with the wallpaper's colours.
  "android-icon-monochrome.png": {
    size: 1024,
    layers: [mark(WHITE, ADAPTIVE.from, ADAPTIVE.to)],
  },
  "splash-icon.png": {
    size: 1024,
    layers: [tile(SPLASH.from, SPLASH.to, APP_ICON.radius), mark(INK, SPLASH.from, SPLASH.to)],
  },
  "favicon.png": { size: 48, layers: [tile(0, 1, APP_ICON.radius), mark(INK, 0, 1)] },
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [name, { size, layers }] of Object.entries(files))
    writeFileSync(resolve(images, name), png(rasterize(size, layers)));
  console.log(`app icons: ${images}`);
}
