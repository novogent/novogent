/**
 * Draws shapes and paths into pixels on any runtime, for the places that need a bitmap rather than
 * an SVG: the desktop shell's icons at runtime and the app icon files the icon scripts write.
 * Shapes sit in a unit box; layers paint back to front.
 */
import { MARK_PATHS } from "./mark.ts";

export type Rgb = readonly [number, number, number];

/** Premultiplied BGRA, row by row: the layout Electron's `nativeImage.createFromBitmap` takes. */
export interface Bitmap {
  width: number;
  height: number;
  data: Uint8Array;
}

type Point = readonly [number, number];

/** A path's subpaths as closed polylines in its 64 box, with their bounds. */
interface Outline {
  rings: Point[][];
  min: Point;
  max: Point;
}

export type RasterShape =
  | { kind: "capsule"; ax: number; ay: number; bx: number; by: number; r: number }
  | { kind: "circle"; cx: number; cy: number; r: number }
  /** A square from `from` to `to` with corners rounded by `r`, a fraction of its side. */
  | { kind: "tile"; from: number; to: number; r: number }
  /** A path drawn even-odd, its 64 box scaled into the square from `from` to `to`. */
  | { kind: "outline"; outline: Outline; from: number; to: number };

export interface RasterLayer {
  /** Null cuts the shapes out of the layers below, for a template image that has no second colour. */
  color: Rgb | null;
  shapes: RasterShape[];
}

/** Points on the cubic Bezier from `from` via `a` and `b` to `end`, at `steps` even steps of t. */
function cubicPoints(from: Point, a: Point, b: Point, end: Point, steps: number): Point[] {
  return Array.from({ length: steps }, (_, index) => {
    const t = (index + 1) / steps;
    const u = 1 - t;
    return [
      u * u * u * from[0] + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t * t * t * end[0],
      u * u * u * from[1] + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t * t * t * end[1],
    ];
  });
}

/** A path of absolute M, L, C and Z only, the commands `MARK_PATHS` is written in. */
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

const BODY = outlineOf(MARK_PATHS.body);
const BALL = outlineOf(MARK_PATHS.ball);

/** Novogent's mark in the square from `from` to `to`: its ink (the body) and its ball. */
export function markShapes(from: number, to: number): { ink: RasterShape[]; ball: RasterShape[] } {
  const at = (outline: Outline): RasterShape => ({ kind: "outline", outline, from, to });
  return { ink: [at(BODY)], ball: [at(BALL)] };
}

function inside(shape: RasterShape, x: number, y: number): boolean {
  switch (shape.kind) {
    case "circle":
      return (x - shape.cx) ** 2 + (y - shape.cy) ** 2 <= shape.r ** 2;
    case "tile": {
      const side = shape.to - shape.from;
      const r = shape.r * side;
      const u = x - shape.from;
      const v = y - shape.from;
      if (u < 0 || u > side || v < 0 || v > side) return false;
      const dx = Math.max(r - u, 0, u - (side - r));
      const dy = Math.max(r - v, 0, v - (side - r));
      return dx * dx + dy * dy <= r * r;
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

/**
 * Paints the layers back to front with 4x4 supersampling into a `size` square, or into a picture
 * `width` pixels wide whose unit stays its height.
 */
export function rasterize(size: number, layers: RasterLayer[], width = size): Bitmap {
  const data = new Uint8Array(width * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < width; px++) {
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
        if (layer.color === null) {
          [r, g, b, a] = [r, g, b, a].map((v) => v * (1 - coverage)) as [
            number,
            number,
            number,
            number,
          ];
          continue;
        }
        // Premultiplied "source over".
        r = layer.color[0] * coverage + r * (1 - coverage);
        g = layer.color[1] * coverage + g * (1 - coverage);
        b = layer.color[2] * coverage + b * (1 - coverage);
        a = 255 * coverage + a * (1 - coverage);
      }
      const at = (py * width + px) * 4;
      data[at] = Math.round(b);
      data[at + 1] = Math.round(g);
      data[at + 2] = Math.round(r);
      data[at + 3] = Math.round(a);
    }
  }
  return { width, height: size, data };
}
