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
import { APP_ICON, GROUNDS, NOVOGENT_MARK, type Oklch } from "@novogent/tokens";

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

const hexOf = ({ l, c, h }: Oklch): string => toHex(oklchToRgb(l, c, h));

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

type Stroke = readonly (readonly [number, number])[];

/** An arc about (`cx`, `cy`) in steps of 15 degrees, clockwise from the right as y points down. */
function arc(cx: number, cy: number, r: number, from: number, to: number): Stroke {
  const steps = Math.ceil(Math.abs(to - from) / 15);
  return Array.from({ length: steps + 1 }, (_, index) => {
    const turn = ((from + ((to - from) * index) / steps) * Math.PI) / 180;
    return [cx + r * Math.cos(turn), cy + r * Math.sin(turn)] as const;
  });
}

/** Digits as pen strokes in a box `GLYPH_WIDTH` wide and 1 high, round like the app's own type. */
const GLYPH_WIDTH = 0.6;
const GLYPHS: Record<string, readonly Stroke[]> = {
  "0": [[...arc(0.3, 0.3, 0.3, 180, 360), ...arc(0.3, 0.7, 0.3, 0, 180), [0, 0.3]]],
  "1": [
    [
      [0.1, 0.2],
      [0.36, 0],
      [0.36, 1],
    ],
  ],
  "2": [[...arc(0.3, 0.29, 0.29, 190, 395), [0.02, 1], [0.6, 1]]],
  "3": [arc(0.29, 0.25, 0.25, 205, 450), arc(0.29, 0.73, 0.28, -90, 155)],
  "4": [
    [
      [0.46, 1],
      [0.46, 0],
      [0, 0.7],
      [0.62, 0.7],
    ],
  ],
  "5": [[[0.55, 0], [0.1, 0], [0.05, 0.46], ...arc(0.28, 0.69, 0.31, -130, 145)]],
  "6": [
    arc(0.3, 0.7, 0.3, 0, 360),
    [
      [0.03, 0.57],
      [0.4, 0],
    ],
  ],
  "7": [
    [
      [0, 0],
      [0.6, 0],
      [0.2, 1],
    ],
  ],
  "8": [arc(0.3, 0.24, 0.24, 0, 360), arc(0.3, 0.72, 0.28, 0, 360)],
  "9": [
    arc(0.3, 0.3, 0.3, 0, 360),
    [
      [0.57, 0.43],
      [0.2, 1],
    ],
  ],
  "+": [
    [
      [0.02, 0.5],
      [0.58, 0.5],
    ],
    [
      [0.3, 0.22],
      [0.3, 0.78],
    ],
  ],
};
const GLYPH_GAP = 0.24;

/** How wide `label` stands at `height`. */
const labelWidth = (label: string, height: number): number =>
  height * (label.length * GLYPH_WIDTH + (label.length - 1) * GLYPH_GAP);

/** `label` centred at (cx, cy), `height` high, as capsules of `weight` of that height. */
function labelShapes(
  label: string,
  cx: number,
  cy: number,
  height: number,
  weight: number,
): RasterShape[] {
  const left = cx - labelWidth(label, height) / 2;
  const top = cy - height / 2;
  return [...label].flatMap((char, index) => {
    const x = left + index * height * (GLYPH_WIDTH + GLYPH_GAP);
    return (GLYPHS[char] ?? []).flatMap((stroke) =>
      stroke.slice(1).map((to, at): RasterShape => ({
        kind: "capsule",
        ax: x + stroke[at]![0] * height,
        ay: top + stroke[at]![1] * height,
        bx: x + to[0] * height,
        by: top + to[1] * height,
        r: (weight * height) / 2,
      })),
    );
  });
}

/** What the badge says: the count up to 9, then "9+". */
export function countLabel(count: number): string {
  return count > 9 ? "9+" : String(Math.max(0, Math.floor(count)));
}

/** A red badge with `label` in white, centred at (cx, cy) with radius r. */
function badge(label: string, cx: number, cy: number, r: number): RasterLayer[] {
  return [
    { color: BADGE, shapes: [{ kind: "circle", cx, cy, r }] },
    { color: WHITE, shapes: labelShapes(label, cx, cy, r * 0.95, 0.18) },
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

/** The menu bar icon's height in points. */
export const MENU_BAR_SIZE = 18;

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

/** The menu bar's pill beside the mark, in units of the icon's height. */
const PILL = { top: 0.17, height: 0.72, gap: 0.12 };

/** The rings around the antenna's ball while a Bot is at work on this computer. */
const SIGNAL = { cx: 0.5, cy: 0.105, r: 0.2, turn: 22, stroke: 0.08 };

const capsules = (stroke: Stroke, width: number): RasterShape[] =>
  stroke.slice(1).map(([bx, by], at) => {
    const [ax, ay] = stroke[at]!;
    return { kind: "capsule", ax, ay, bx, by, r: width / 2 };
  });

/**
 * The macOS menu bar icon, all of it one template image the system tints: the mark, a pill beside
 * it with the count cut out while something waits, and signals from its antenna while a Bot runs
 * a command on this computer.
 */
export function templateIcon(size: number, count = 0, working = false): Bitmap {
  const { ink, ball } = markShapes(0, 1);
  const { cx, cy, r, turn, stroke } = SIGNAL;
  const signals = working
    ? [arc(cx, cy, r, -turn, turn), arc(cx, cy, r, 180 - turn, 180 + turn)].flatMap((side) =>
        capsules(side, stroke),
      )
    : [];
  const layers: RasterLayer[] = [{ color: BLACK, shapes: [...ink, ...ball, ...signals] }];
  if (count <= 0) return rasterize(size, layers);
  const label = countLabel(count);
  const digits = PILL.height * 0.6;
  const width = Math.max(PILL.height, labelWidth(label, digits) + PILL.height * 0.62);
  const left = 1 + PILL.gap;
  const [y, half] = [PILL.top + PILL.height / 2, PILL.height / 2];
  layers.push(
    {
      color: BLACK,
      shapes: [
        { kind: "capsule", ax: left + half, ay: y, bx: left + width - half, by: y, r: half },
      ],
    },
    { color: null, shapes: labelShapes(label, left + width / 2, y, digits, 0.2) },
  );
  // Whole points, so both scales of the image have the same size.
  return rasterize(
    size,
    layers,
    Math.ceil((left + width) * MENU_BAR_SIZE) * (size / MENU_BAR_SIZE),
  );
}

/** The Windows taskbar overlay: the count alone, filling the small square. */
export function badgeIcon(size: number, count: number): Bitmap {
  return rasterize(size, badge(countLabel(count), 0.5, 0.5, 0.5));
}

/**
 * The navigation frame (`--ng-frame`), the same in both themes: the main window's ground
 * before its page paints, and the title bar the window's buttons sit on.
 */
export const FRAME_GROUND = hexOf(GROUNDS.frame);
/** What is drawn on it: the window buttons' signs. */
export const FRAME_INK = hexOf(GROUNDS.frameInk);

/** A page's own ground (`--ng-bg`), under a window that holds a page alone, such as a sign-in. */
export function windowBackground(dark: boolean): string {
  return hexOf(dark ? GROUNDS.dark : GROUNDS.light);
}
