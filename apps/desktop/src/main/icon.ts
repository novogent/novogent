/**
 * The shell's icons, drawn in code so the count on the tray and the taskbar can be any number
 * and every size stays sharp: the Novogent mark (`NOVOGENT_MARK` in packages/tokens) on its tile, a
 * template version for the macOS menu bar, and a count badge. Output is premultiplied BGRA, the
 * layout `nativeImage.createFromBitmap` takes.
 */
import { cubicPoints } from "@novogent/avatar";
import { APP_ICON, NOVOGENT_MARK } from "@novogent/tokens";

export type Rgb = readonly [number, number, number];

export interface Bitmap {
  width: number;
  height: number;
  data: Buffer;
}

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

type Point = readonly [number, number];

/** A path's subpaths as closed polylines in the mark's 64 box, with their bounds. */
interface Outline {
  rings: Point[][];
  min: Point;
  max: Point;
}

type Shape =
  | { kind: "capsule"; ax: number; ay: number; bx: number; by: number; r: number }
  | { kind: "circle"; cx: number; cy: number; r: number }
  | { kind: "tile"; r: number }
  /** An outline drawn even-odd into the square from `from` to `to` of the unit box. */
  | { kind: "outline"; outline: Outline; from: number; to: number };

/** A path of absolute M, L, C and Z only, the commands `NOVOGENT_MARK` is written in. */
function outlineOf(d: string): Outline {
  const tokens = d.match(/[MLCZ]|-?\d*\.?\d+/g) ?? [];
  const rings: Point[][] = [];
  let ring: Point[] = [];
  let at: Point = [0, 0];
  let index = 0;
  const pair = (): Point => [Number(tokens[index++]), Number(tokens[index++])];
  while (index < tokens.length) {
    const command = tokens[index++];
    if (command === "M") {
      if (ring.length > 0) rings.push(ring);
      at = pair();
      ring = [at];
    } else if (command === "L") {
      at = pair();
      ring.push(at);
    } else if (command === "C") {
      const [a, b, end] = [pair(), pair(), pair()];
      ring.push(...cubicPoints(at, a, b, end, 12));
      at = end;
    }
  }
  if (ring.length > 0) rings.push(ring);
  const all = rings.flat();
  return {
    rings,
    min: [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1]))],
    max: [Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))],
  };
}

/** Even-odd: a point is inside when a ray from it crosses the rings an odd number of times. */
function insideOutline({ rings, min, max }: Outline, x: number, y: number): boolean {
  if (x < min[0] || x > max[0] || y < min[1] || y > max[1]) return false;
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i];
      const b = ring[j];
      if (!a || !b) continue;
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
        inside = !inside;
      }
    }
  }
  return inside;
}

const BODY = outlineOf(NOVOGENT_MARK.body);
const STEM = outlineOf(NOVOGENT_MARK.stem);
const BALL = outlineOf(NOVOGENT_MARK.ball);

/** The mark in the square from `from` to `to`: its ink (body and stem) and its ball. */
function mark(from: number, to: number): { ink: Shape[]; ball: Shape[] } {
  const at = (outline: Outline): Shape => ({ kind: "outline", outline, from, to });
  return { ink: [at(STEM), at(BODY)], ball: [at(BALL)] };
}

interface Layer {
  color: Rgb;
  shapes: Shape[];
}

function inside(shape: Shape, x: number, y: number): boolean {
  switch (shape.kind) {
    case "circle":
      return (x - shape.cx) ** 2 + (y - shape.cy) ** 2 <= shape.r ** 2;
    case "tile": {
      const dx = Math.max(shape.r - x, 0, x - (1 - shape.r));
      const dy = Math.max(shape.r - y, 0, y - (1 - shape.r));
      return x >= 0 && x <= 1 && y >= 0 && y <= 1 && dx * dx + dy * dy <= shape.r ** 2;
    }
    case "capsule": {
      const vx = shape.bx - shape.ax;
      const vy = shape.by - shape.ay;
      const t = Math.min(
        1,
        Math.max(0, ((x - shape.ax) * vx + (y - shape.ay) * vy) / (vx * vx + vy * vy || 1)),
      );
      return (x - shape.ax - t * vx) ** 2 + (y - shape.ay - t * vy) ** 2 <= shape.r ** 2;
    }
    case "outline": {
      const scale = 64 / (shape.to - shape.from);
      return insideOutline(shape.outline, (x - shape.from) * scale, (y - shape.from) * scale);
    }
  }
}

const SAMPLES = 4;

/** Paints the layers back to front with 4x4 supersampling. */
function rasterize(size: number, layers: Layer[]): Bitmap {
  const data = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (const layer of layers) {
        let hits = 0;
        for (let sy = 0; sy < SAMPLES; sy++) {
          for (let sx = 0; sx < SAMPLES; sx++) {
            const x = (px + (sx + 0.5) / SAMPLES) / size;
            const y = (py + (sy + 0.5) / SAMPLES) / size;
            if (layer.shapes.some((shape) => inside(shape, x, y))) hits++;
          }
        }
        const coverage = hits / (SAMPLES * SAMPLES);
        if (coverage === 0) continue;
        // Premultiplied "source over".
        r = layer.color[0] * coverage + r * (1 - coverage);
        g = layer.color[1] * coverage + g * (1 - coverage);
        b = layer.color[2] * coverage + b * (1 - coverage);
        a = 255 * coverage + a * (1 - coverage);
      }
      const at = (py * size + px) * 4;
      data[at] = Math.round(b);
      data[at + 1] = Math.round(g);
      data[at + 2] = Math.round(r);
      data[at + 3] = Math.round(a);
    }
  }
  return { width: size, height: size, data };
}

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
function badge(label: string, cx: number, cy: number, r: number): Layer[] {
  const height = r * 0.95;
  const width = height * 0.55;
  const gap = height * 0.22;
  const stroke = height * 0.09;
  const total = label.length * width + (label.length - 1) * gap;
  const glyphs: Shape[] = [];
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

/** The mark in the tile's ink on its lime tile, as apps/web/public/app-icon.svg draws it. */
function onTile(from: number, to: number): Layer[] {
  const { ink, ball } = mark(from, to);
  return [
    { color: TILE, shapes: [{ kind: "tile", r: APP_ICON.radius }] },
    { color: TILE_INK, shapes: [...ink, ...ball] },
  ];
}

/** The app icon. */
export function appIcon(size: number): Bitmap {
  return rasterize(size, onTile(APP_ICON.inset, 1 - APP_ICON.inset));
}

/** The tray icon on Windows and Linux: the app icon, with a count badge when anything waits. */
export function trayIcon(size: number, count: number): Bitmap {
  const layers = onTile(0.12, 0.88);
  if (count > 0) layers.push(...badge(countLabel(count), 0.7, 0.3, 0.3));
  return rasterize(size, layers);
}

/** The macOS menu bar icon: the mark alone, black, for a template image the system tints. */
export function templateIcon(size: number): Bitmap {
  const { ink, ball } = mark(0, 1);
  return rasterize(size, [{ color: BLACK, shapes: [...ink, ...ball] }]);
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
