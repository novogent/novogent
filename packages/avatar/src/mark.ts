import type { AvatarLook } from "./look.ts";

import { plainLook } from "./look.ts";
import { stillFace, type StillEyes } from "./still.ts";

/**
 * The Bot Novogent's mark draws: the plain head with its antenna, smiling the way a Bot does when it
 * has finished its work (`done`).
 */
const NOVOGENT_FACE: { look: AvatarLook; eyes: StillEyes } = {
  look: plainLook("original"),
  eyes: "happy",
};

type Matrix = readonly [number, number, number, number, number, number];
type Point = readonly [number, number];

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** `m` then `n`, as SVG composes `transform="m n"`: n acts on a point first. */
const times = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

const apply = (m: Matrix, [x, y]: Point): Point => [
  m[0] * x + m[2] * y + m[4],
  m[1] * x + m[3] * y + m[5],
];

/** The translate, scale and rotate (about the origin) steps `stillFace` writes, as one matrix. */
function matrixOf(transform: string): Matrix {
  let m = IDENTITY;
  for (const [, name, args] of transform.matchAll(/(translate|scale|rotate)\(([^)]*)\)/g)) {
    const [a = 0, b] = (args ?? "")
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    const turn = (a * Math.PI) / 180;
    const step: Matrix =
      name === "translate"
        ? [1, 0, 0, 1, a, b ?? 0]
        : name === "scale"
          ? [a, 0, 0, b ?? a, 0, 0]
          : [Math.cos(turn), Math.sin(turn), -Math.sin(turn), Math.cos(turn), 0, 0];
    m = times(m, step);
  }
  return m;
}

/** A segment of the end path: a line to a point, or a cubic through two control points to one. */
type Segment = { to: Point } | { c1: Point; c2: Point; to: Point };

/**
 * The elliptical arc from `from` to `to` as cubic segments of at most a quarter turn each, by the
 * endpoint-to-centre conversion in SVG 1.1 appendix F.6.5.
 */
function arcSegments(
  from: Point,
  rx: number,
  ry: number,
  angle: number,
  large: boolean,
  sweep: boolean,
  to: Point,
): Segment[] {
  const phi = (angle * Math.PI) / 180;
  const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
  const dx = (from[0] - to[0]) / 2;
  const dy = (from[1] - to[1]) / 2;
  const x1 = cos * dx + sin * dy;
  const y1 = -sin * dx + cos * dy;
  // Radii too small to reach scale up until they just do.
  const grow = Math.max(1, Math.sqrt((x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)));
  rx *= grow;
  ry *= grow;
  const sum = rx * rx * y1 * y1 + ry * ry * x1 * x1;
  const root = Math.sqrt(Math.max(0, (rx * rx * ry * ry - sum) / sum)) * (large === sweep ? -1 : 1);
  const cx1 = (root * rx * y1) / ry;
  const cy1 = (-root * ry * x1) / rx;
  const cx = cos * cx1 - sin * cy1 + (from[0] + to[0]) / 2;
  const cy = sin * cx1 + cos * cy1 + (from[1] + to[1]) / 2;
  const angleOf = (ux: number, uy: number) => Math.atan2(uy, ux);
  const start = angleOf((x1 - cx1) / rx, (y1 - cy1) / ry);
  let turn = angleOf((-x1 - cx1) / rx, (-y1 - cy1) / ry) - start;
  if (sweep && turn < 0) turn += 2 * Math.PI;
  if (!sweep && turn > 0) turn -= 2 * Math.PI;
  const count = Math.max(1, Math.ceil(Math.abs(turn) / (Math.PI / 2) - 1e-9));
  const step = turn / count;
  const k = (4 / 3) * Math.tan(step / 4);
  const at = (t: number): Point => [
    cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin,
    cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos,
  ];
  const tangent = (t: number): Point => [
    -rx * Math.sin(t) * cos - ry * Math.cos(t) * sin,
    -rx * Math.sin(t) * sin + ry * Math.cos(t) * cos,
  ];
  return Array.from({ length: count }, (_, index) => {
    const a = start + index * step;
    const b = a + step;
    const [pa, pb, ta, tb] = [at(a), at(b), tangent(a), tangent(b)];
    return {
      c1: [pa[0] + k * ta[0], pa[1] + k * ta[1]],
      c2: [pb[0] - k * tb[0], pb[1] - k * tb[1]],
      to: index === count - 1 ? to : pb,
    };
  });
}

/** Rings of an absolute M, L, H, V, C, Q, A and Z path, every point mapped by `m`. */
function ringsOf(d: string, m: Matrix): { start: Point; segments: Segment[] }[] {
  const tokens = d.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? [];
  const rings: { start: Point; segments: Segment[] }[] = [];
  let index = 0;
  let at: Point = [0, 0];
  let command = "";
  const number = () => Number(tokens[index++]);
  const point = (): Point => [number(), number()];
  const map = (segment: Segment): Segment =>
    "c1" in segment
      ? { c1: apply(m, segment.c1), c2: apply(m, segment.c2), to: apply(m, segment.to) }
      : { to: apply(m, segment.to) };
  const add = (...segments: Segment[]) => rings.at(-1)?.segments.push(...segments.map(map));
  while (index < tokens.length) {
    const token = tokens[index] ?? "";
    if (/[A-Za-z]/.test(token)) {
      if (token !== token.toUpperCase()) throw new Error(`The mark takes absolute paths: ${token}`);
      command = token;
      index++;
      if (command === "Z") continue;
    }
    switch (command) {
      case "M":
        at = point();
        rings.push({ start: apply(m, at), segments: [] });
        command = "L";
        break;
      case "L":
        add({ to: (at = point()) });
        break;
      case "H":
        add({ to: (at = [number(), at[1]]) });
        break;
      case "V":
        add({ to: (at = [at[0], number()]) });
        break;
      case "C":
        add({ c1: point(), c2: point(), to: (at = point()) });
        break;
      case "Q": {
        const [q, to] = [point(), point()];
        const third = (p: Point): Point => [
          p[0] + (2 / 3) * (q[0] - p[0]),
          p[1] + (2 / 3) * (q[1] - p[1]),
        ];
        add({ c1: third(at), c2: third(to), to });
        at = to;
        break;
      }
      case "A": {
        const [rx, ry, angle, large, sweep] = [number(), number(), number(), number(), number()];
        const to = point();
        add(...arcSegments(at, rx, ry, angle, large === 1, sweep === 1, to));
        at = to;
        break;
      }
      default:
        throw new Error(`The mark cannot draw "${command}"`);
    }
  }
  return rings;
}

/** The side of the box the mark is drawn in, and the room it leaves on its longer side. */
const MARK_BOX = 64;
const MARK_MARGIN = 4;

function markPaths(): { body: string; ball: string } {
  const face = stillFace(NOVOGENT_FACE.look, NOVOGENT_FACE.eyes);
  const ball = face.antenna;
  if (!ball) throw new Error("The mark's Bot wears its antenna");
  const eyes = matrixOf(face.eyesTransform);
  const rings = [
    ...ringsOf(face.head, matrixOf(face.headTransform)),
    ...face.eyes.flatMap((eye) => ringsOf(eye.d, times(eyes, matrixOf(eye.transform)))),
  ];
  // Fits head and ball together into the box, centred, the longer side short of it by the margins.
  const points = rings.flatMap(({ start, segments }) => [start, ...segments.map(({ to }) => to)]);
  const xs = [...points.map(([x]) => x), ball.x - ball.r, ball.x + ball.r];
  const ys = [...points.map(([, y]) => y), ball.y - ball.r, ball.y + ball.r];
  const [left, right, top, bottom] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ];
  const scale = (MARK_BOX - 2 * MARK_MARGIN) / Math.max(right - left, bottom - top);
  const fit: Matrix = [
    scale,
    0,
    0,
    scale,
    MARK_BOX / 2 - (scale * (left + right)) / 2,
    MARK_BOX / 2 - (scale * (top + bottom)) / 2,
  ];
  const n = (value: number) => String(Math.round(value * 1000) / 1000);
  const p = (point: Point) => {
    const [x, y] = apply(fit, point);
    return `${n(x)} ${n(y)}`;
  };
  const body = rings
    .map(
      ({ start, segments }) =>
        `M${p(start)}${segments
          .map((segment) =>
            "c1" in segment
              ? `C${p(segment.c1)} ${p(segment.c2)} ${p(segment.to)}`
              : `L${p(segment.to)}`,
          )
          .join("")}Z`,
    )
    .join("");
  const { x, y, r } = ball;
  const k = 0.5523 * r;
  const circle = `M${p([x, y - r])}C${p([x + k, y - r])} ${p([x + r, y - k])} ${p([x + r, y])}C${p([x + r, y + k])} ${p([x + k, y + r])} ${p([x, y + r])}C${p([x - k, y + r])} ${p([x - r, y + k])} ${p([x - r, y])}C${p([x - r, y - k])} ${p([x - k, y - r])} ${p([x, y - r])}Z`;
  return { body, ball: circle };
}

/**
 * Novogent's mark: `NOVOGENT_FACE` in a 64 by 64 box, in absolute M, L, C and Z only, so the
 * desktop shell and the icon scripts rasterize the same drawing every SVG shows. `body` is the head
 * with its eyes cut out (fill it even-odd), in the ink of the ground it stands on; `ball` is the
 * antenna's ball, in the highlight's lime (the colours are `NOVOGENT_MARK` in packages/tokens).
 */
export const MARK_PATHS = markPaths();
