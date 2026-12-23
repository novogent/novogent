/**
 * The shell's icons, drawn in code so the count on the tray and the taskbar can be any number
 * and every size stays sharp: the Novogent mark (`MARK_PATHS` in packages/avatar) on its tile, a
 * template version for the macOS menu bar, and a count badge, drawn by `rasterize` in
 * packages/avatar into premultiplied BGRA, the layout `nativeImage.createFromBitmap` takes.
 */
import {
  markShapes,
  rasterize,
  type Bitmap,
  type RasterLayer,
  type RasterShape,
  type Rgb,
} from "@novogent/avatar";
import { APP_ICON, NOVOGENT_MARK } from "@novogent/tokens";

export type { Bitmap, Rgb };

/** OKLCH to 8-bit sRGB, so colours are written as the tokens write them. */
export function oklchToRgb(l: number, c: number, h: number): Rgb {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l1 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m1 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s1 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l1 - 3.3077115913 * m1 + 0.2309699292 * s1,
    -1.2684380046 * l1 + 2.6097574011 * m1 - 0.3413193965 * s1,
    -0.0041960863 * l1 - 0.7034186147 * m1 + 1.707614701 * s1,
  ];
  const [r = 0, g = 0, bl = 0] = linear.map((x) => {
    const v = Math.min(1, Math.max(0, x));
    const gamma = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.round(gamma * 255);
  });
  return [r, g, bl];
}

export function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

const TILE = oklchToRgb(NOVOGENT_MARK.lime.l, NOVOGENT_MARK.lime.c, NOVOGENT_MARK.lime.h);
const TILE_INK = oklchToRgb(
  NOVOGENT_MARK.tileInk.l,
  NOVOGENT_MARK.tileInk.c,
  NOVOGENT_MARK.tileInk.h,
);
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
/** `--ng-danger` in light mode: badges read the same on light and dark bars. */
const BADGE = oklchToRgb(0.57, 0.2, 27);

/** Seven segments per digit, plus "+": legible at 16 pixels, drawn as capsules. */
const SEGMENTS: Record<string, [number, number, number, number][]> = (() => {
  const s = {
    a: [0, 0, 1, 0],
    b: [1, 0, 1, 0.5],
    c: [1, 0.5, 1, 1],
    d: [0, 1, 1, 1],
    e: [0, 0.5, 0, 1],
    f: [0, 0, 0, 0.5],
    g: [0, 0.5, 1, 0.5],
  } as const;
  const digits: Record<string, string> = {
    "0": "abcdef",
    "1": "bc",
    "2": "abged",
    "3": "abgcd",
    "4": "fgbc",
    "5": "afgcd",
    "6": "afgedc",
    "7": "abc",
    "8": "abcdefg",
    "9": "abcdfg",
  };
  const table: Record<string, [number, number, number, number][]> = {
    "+": [
      [0, 0.5, 1, 0.5],
      [0.5, 0.2, 0.5, 0.8],
    ],
  };
  for (const [digit, names] of Object.entries(digits)) {
    table[digit] = [...names].map((name) => [...s[name as keyof typeof s]]);
  }
  return table;
})();

/** What the badge says: the count up to 9, then "9+". */
export function countLabel(count: number): string {
  return count > 9 ? "9+" : String(Math.max(0, Math.floor(count)));
}

/** A red badge with `label` in white, centred at (cx, cy) with radius r. */
function badge(label: string, cx: number, cy: number, r: number): RasterLayer[] {
  const height = r * 0.95;
  const width = height * 0.55;
  const gap = height * 0.22;
  const stroke = height * 0.09;
  const total = label.length * width + (label.length - 1) * gap;
  const glyphs: RasterShape[] = [];
  [...label].forEach((char, index) => {
    const left = cx - total / 2 + index * (width + gap);
    const top = cy - height / 2;
    for (const [ax, ay, bx, by] of SEGMENTS[char] ?? []) {
      glyphs.push({
        kind: "capsule",
        ax: left + ax * width,
        ay: top + ay * height,
        bx: left + bx * width,
        by: top + by * height,
        r: stroke,
      });
    }
  });
  return [
    { color: BADGE, shapes: [{ kind: "circle", cx, cy, r }] },
    { color: WHITE, shapes: glyphs },
  ];
}

/**
 * The app icon's tile from `from` to `to` of the unit box, the mark in the tile's ink on its lime
 * set in by `inset` of the tile's side, as apps/web/public/app-icon.svg draws it.
 */
function onTile(from: number, to: number, inset: number): RasterLayer[] {
  const side = to - from;
  const { ink, ball } = markShapes(from + inset * side, to - inset * side);
  return [
    { color: TILE, shapes: [{ kind: "tile", from, to, r: APP_ICON.radius }] },
    { color: TILE_INK, shapes: [...ink, ...ball] },
  ];
}

/** The app icon on Windows and Linux, and in a window: the tile fills the square. */
export function appIcon(size: number): Bitmap {
  return rasterize(size, onTile(0, 1, APP_ICON.inset));
}

/**
 * The macOS app icon on Apple's grid: the tile 824 of 1024 wide with 100 clear around it, the size
 * every other app's icon has in the Dock and Finder. A tile filling the square looks a size larger.
 */
export function macIcon(size: number): Bitmap {
  return rasterize(size, onTile(100 / 1024, 924 / 1024, APP_ICON.inset));
}

/** Where the tray's mark for a Bot at work on this computer stands, and the gap around it. */
const WORK = { cx: 0.79, cy: 0.79, r: 0.17 };
const WORK_GAP = 0.07;

/**
 * The tray icon on Windows and Linux: the app icon, with a count badge when anything waits and a
 * white dot in a black ring while a Bot runs a command on this computer.
 */
export function trayIcon(size: number, count: number, working = false): Bitmap {
  const layers = onTile(0, 1, 0.12);
  if (working)
    layers.push(
      { color: BLACK, shapes: [{ kind: "circle", ...WORK, r: WORK.r + WORK_GAP }] },
      { color: WHITE, shapes: [{ kind: "circle", ...WORK }] },
    );
  if (count > 0) layers.push(...badge(countLabel(count), 0.7, 0.3, 0.3));
  return rasterize(size, layers);
}

/**
 * The macOS menu bar icon: the mark alone, black, for a template image the system tints. While a
 * Bot runs a command on this computer the mark is smaller and a dot stands beside its foot.
 */
export function templateIcon(size: number, working = false): Bitmap {
  const { ink, ball } = markShapes(0, working ? 0.72 : 1);
  const dot: RasterShape[] = working ? [{ kind: "circle", ...WORK }] : [];
  return rasterize(size, [{ color: BLACK, shapes: [...ink, ...ball, ...dot] }]);
}

/** The Windows taskbar overlay: the count alone, filling the small square. */
export function badgeIcon(size: number, count: number): Bitmap {
  return rasterize(size, badge(countLabel(count), 0.5, 0.5, 0.5));
}

/**
 * The navigation frame's black (`--ng-frame`), the same in both themes: the main window's ground
 * before its page paints, and the title bar the window's buttons sit on.
 */
export const FRAME_GROUND = toHex(oklchToRgb(0, 0, 0));

/** A page's own ground (`--ng-bg`), under a window that holds a page alone, such as a sign-in. */
export function windowBackground(dark: boolean): string {
  return toHex(dark ? oklchToRgb(0.14, 0, 0) : oklchToRgb(1, 0, 0));
}
