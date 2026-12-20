// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
/** The head outlines, as points in the 240 box where the plain head spans 20 to 220. */

export interface Point {
  x: number;
  y: number;
}

/** The distance a ray from the origin travels before it leaves a part, or -1 when it misses. */
type Part = (ux: number, uy: number, angle: number) => number;

const CENTER = 120;
/** Points on a shape's outline. */
const SAMPLES = 220;

const at = (index: number): Point => ({
  x: Math.cos(-Math.PI / 2 + (index * 2 * Math.PI) / SAMPLES),
  y: Math.sin(-Math.PI / 2 + (index * 2 * Math.PI) / SAMPLES),
});
const unit = (x: number, y: number): Point => {
  const length = Math.hypot(x, y) || 1;
  return { x: x / length, y: y / length };
};
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const mean = (values: readonly number[], index: number, reach: number) => {
  let total = 0;
  for (let step = -reach; step <= reach; step++) {
    total += values[(index + step + values.length) % values.length] ?? 0;
  }
  return total / (2 * reach + 1);
};

/** Rounds a closed run of numbers by averaging each with its neighbours. */
function smooth(values: number[], softness: number, passes: number): number[] {
  const reach = Math.round(softness);
  let out = values;
  for (let pass = 0; pass < passes && reach > 0; pass++) {
    const from = out;
    out = from.map((_, index) => mean(from, index, reach));
  }
  return out;
}

function smoothPoints(points: Point[], softness: number, passes: number): Point[] {
  const xs = smooth(
    points.map((point) => point.x),
    softness,
    passes,
  );
  const ys = smooth(
    points.map((point) => point.y),
    softness,
    passes,
  );
  return xs.map((x, index) => ({ x, y: ys[index] ?? 0 }));
}

/** The outline of several parts together: the farthest any of them reaches along each ray. */
function trace(origin: Point, parts: readonly Part[], softness = 0): Point[] {
  const reach = Array.from({ length: SAMPLES }, (_, index) => {
    const ray = at(index);
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / SAMPLES;
    return Math.max(0, ...parts.map((part) => part(ray.x, ray.y, angle)));
  });
  return smooth(reach, softness, 3).map((radius, index) => {
    const ray = at(index);
    return { x: origin.x + ray.x * radius, y: origin.y + ray.y * radius };
  });
}

const circle =
  (x: number, y: number, r: number): Part =>
  (ux, uy) => {
    const along = x * ux + y * uy;
    const inside = r * r - (x * x + y * y - along * along);
    return inside >= 0 ? along + Math.sqrt(inside) : -1;
  };

/** A closed run of points relative to the origin, such as a convex hull. */
const polygon =
  (points: readonly Point[]): Part =>
  (ux, uy) => {
    let best = -1;
    points.forEach((p, index) => {
      const q = points[(index + 1) % points.length] ?? p;
      const ex = q.x - p.x;
      const ey = q.y - p.y;
      const slope = ux * ey - uy * ex;
      if (Math.abs(slope) < 1e-9) return;
      const t = (p.x * ey - p.y * ex) / slope;
      const u = (p.x * uy - p.y * ux) / slope;
      if (t > 0 && u >= 0 && u <= 1) best = Math.max(best, t);
    });
    return best;
  };

const ring = (x: number, y: number, rx: number, ry: number, count: number): Point[] =>
  Array.from({ length: count }, (_, index) => {
    const t = (index / count) * Math.PI * 2;
    return { x: x + Math.cos(t) * rx, y: y + Math.sin(t) * ry };
  });

function convexHull(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (run: readonly Point[]) => {
    const out: Point[] = [];
    for (const point of run) {
      for (;;) {
        const b = out.at(-1);
        const a = out.at(-2);
        if (!a || !b) break;
        if ((b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x) > 0) break;
        out.pop();
      }
      out.push(point);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

const between = (a: readonly Point[], b: readonly Point[], t: number): Point[] =>
  a.map((p, index) => {
    const q = b[index] ?? p;
    return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
  });

const boundsOf = (points: readonly Point[]) => {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  return {
    width: right - left,
    height: bottom - top,
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    top,
    bottom,
  };
};

const placed = (points: readonly Point[], from: Point, scale: number, dy = 0): Point[] =>
  points.map((p) => ({
    x: CENTER + (p.x - from.x) * scale,
    y: CENTER + dy + (p.y - from.y) * scale,
  }));

/** Scales the outline to `size` and centres the frame of `like`, the outline itself by default. */
export function fit(
  points: readonly Point[],
  size: number,
  { dy = 0, like = points }: { dy?: number; like?: readonly Point[] } = {},
): Point[] {
  const frame = boundsOf(like);
  return placed(points, frame, size / Math.max(frame.width, frame.height), dy);
}

/**
 * `fit` about the outline's centre of mass: an odd flower has one petal on top and two below, so
 * the middle of its frame sits above the middle a person sees.
 */
export function fitMass(points: readonly Point[], size: number): Point[] {
  const frame = boundsOf(points);
  let area = 0;
  let x = 0;
  let y = 0;
  points.forEach((p, index) => {
    const q = points[(index + 1) % points.length] ?? p;
    const cross = p.x * q.y - q.x * p.y;
    area += cross;
    x += (p.x + q.x) * cross;
    y += (p.y + q.y) * cross;
  });
  const middle = { x: x / (3 * area), y: y / (3 * area) };
  return placed(points, middle, size / Math.max(frame.width, frame.height));
}

export const scaled = (points: readonly Point[], x: number, y = x): Point[] =>
  points.map((p) => ({ x: CENTER + (p.x - CENTER) * x, y: CENTER + (p.y - CENTER) * y }));

export const upsideDown = (points: readonly Point[]): Point[] =>
  points.map((p) => ({ x: p.x, y: 2 * CENTER - p.y })).reverse();

interface Segment {
  length: number;
  at: (u: number) => Point;
}

function sampled(segments: readonly Segment[]): Point[] {
  const total = segments.reduce((sum, segment) => sum + segment.length, 0);
  const points: Point[] = [];
  let index = 0;
  let passed = 0;
  for (let k = 0; k < SAMPLES; k++) {
    const want = (k * total) / SAMPLES;
    let segment = segments[index];
    while (segment && index < segments.length - 1 && passed + segment.length < want) {
      passed += segment.length;
      segment = segments[++index];
    }
    if (segment) points.push(segment.at((want - passed) / (segment.length || 1)));
  }
  return points;
}

const line = (a: Point, b: Point): Segment => ({
  length: distance(a, b),
  at: (u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }),
});

interface Corner {
  from: Point;
  to: Point;
  segment: Segment;
}

/** One rounded corner at `v`; see `roundedPolygon`. */
function cornerAt(a: Point, v: Point, b: Point, radius: number, corner: number): Corner {
  const da = unit(a.x - v.x, a.y - v.y);
  const db = unit(b.x - v.x, b.y - v.y);
  const angle = Math.acos(Math.max(-1, Math.min(1, da.x * db.x + da.y * db.y)));
  const half = angle / 2;
  const room = Math.min(distance(a, v), distance(b, v)) * 0.5;
  const reach = Math.min(radius / Math.tan(half), room);
  const r = reach * Math.tan(half);
  const on = (side: Point, t: number): Point => ({ x: v.x + side.x * t, y: v.y + side.y * t });
  if (corner > 0 && r > 0) {
    const depth = r / Math.sin(half) - r;
    let power = 2 + (corner / 100) * 6;
    let t = depth / (2 * Math.cos(half) * (1 - 2 ** (-1 / power)));
    // On a short edge the corner bends more like a circle instead of getting smaller.
    if (t > room) {
      t = room;
      const k = depth / (2 * Math.cos(half) * room);
      power = k >= 1 - Math.SQRT1_2 ? 2 : Math.max(2, -1 / Math.log2(1 - k));
    }
    const bend = (value: number) => t + t * Math.sign(value) * Math.abs(value) ** (2 / power);
    const point = (u: number): Point => {
      const f = -Math.PI / 2 - (Math.PI / 2) * u;
      const x = bend(Math.cos(f));
      const y = bend(Math.sin(f));
      return { x: v.x + da.x * x + db.x * y, y: v.y + da.y * x + db.y * y };
    };
    let length = 0;
    for (let k = 1; k <= 24; k++) length += distance(point((k - 1) / 24), point(k / 24));
    return { from: on(da, t), to: on(db, t), segment: { length, at: point } };
  }
  const middle = unit(da.x + db.x, da.y + db.y);
  const c = { x: v.x + middle.x * (r / Math.sin(half)), y: v.y + middle.y * (r / Math.sin(half)) };
  const from = on(da, reach);
  const to = on(db, reach);
  const start = Math.atan2(from.y - c.y, from.x - c.x);
  let sweep = Math.atan2(to.y - c.y, to.x - c.x) - start;
  while (sweep > Math.PI) sweep -= 2 * Math.PI;
  while (sweep <= -Math.PI) sweep += 2 * Math.PI;
  return {
    from,
    to,
    segment: {
      length: Math.abs(sweep) * r,
      at: (u) => ({
        x: c.x + Math.cos(start + sweep * u) * r,
        y: c.y + Math.sin(start + sweep * u) * r,
      }),
    },
  };
}

/**
 * A polygon with rounded corners. `corner` 0 rounds them as circles; higher values bend them like
 * the plain head's corners (a superellipse of the same depth).
 */
export function roundedPolygon(vertices: readonly Point[], radius: number, corner = 0): Point[] {
  const corners = vertices.map((v, index) =>
    cornerAt(
      vertices.at(index - 1) ?? v,
      v,
      vertices[(index + 1) % vertices.length] ?? v,
      radius,
      corner,
    ),
  );
  return sampled(
    corners.flatMap((each, index) => {
      const next = corners[(index + 1) % corners.length] ?? each;
      return [each.segment, line(each.to, next.from)];
    }),
  );
}

export const regular = (sides: number, rotation: number): Point[] =>
  Array.from({ length: sides }, (_, index) => {
    const a = (rotation * Math.PI) / 180 + (index * 2 * Math.PI) / sides - Math.PI / 2;
    return { x: CENTER + Math.cos(a) * 100, y: CENTER + Math.sin(a) * 100 };
  });

export const box = (halfWidth: number, halfHeight: number): Point[] => [
  { x: CENTER - halfWidth, y: CENTER - halfHeight },
  { x: CENTER + halfWidth, y: CENTER - halfHeight },
  { x: CENTER + halfWidth, y: CENTER + halfHeight },
  { x: CENTER - halfWidth, y: CENTER + halfHeight },
];

export function flower(lobes: number, lobe: number, softness: number, rotation = 0): Point[] {
  const reach = 100 * (1 - lobe);
  const petals = Array.from({ length: lobes }, (_, index) => {
    const a = -Math.PI / 2 + (rotation * Math.PI) / 180 + (index * 2 * Math.PI) / lobes;
    return circle(Math.cos(a) * reach, Math.sin(a) * reach, 100 * lobe);
  });
  return trace({ x: CENTER, y: CENTER }, [() => reach * 1.02, ...petals], softness);
}

/** Three puffs: a big one on top and one at each side of a flat bottom. */
export function cloud(top: number, sides: number, spread: number, softness: number): Point[] {
  const r = 46 * sides;
  const half = 40 * spread;
  const slab: Part = (ux, uy) =>
    Math.min(
      Math.abs(ux) > 1e-9 ? half / Math.abs(ux) : Infinity,
      Math.abs(uy) > 1e-9 ? r / Math.abs(uy) : Infinity,
    );
  return trace(
    { x: 120, y: 140 },
    [slab, circle(-half, 0, r), circle(half, 0, r), circle(0, -32 - 10 * (top - 1), 56 * top)],
    softness,
  );
}

/** A round dome over straight sides, with three bumps along the hem. */
export function ghost(length: number, hem: number, softness: number): Point[] {
  const half = 76;
  const top = -20;
  const bottom = 64 * length - 20;
  const r = 26 * hem;
  const body: Part = (ux, uy) =>
    Math.min(
      Math.abs(ux) > 1e-9 ? half / Math.abs(ux) : Infinity,
      uy > 1e-9 ? bottom / uy : uy < -1e-9 ? top / uy : Infinity,
    );
  return trace(
    { x: 120, y: 128 },
    [
      body,
      circle(0, top, half),
      circle(r - half, bottom, r),
      circle(0, bottom, r),
      circle(half - r, bottom, r),
    ],
    softness,
  );
}

/** A round face with three soft tips on top; `lean` bends them sideways, -1 to 1 or beyond. */
export function flame({
  middle,
  sides,
  width,
  softness,
  lean = 0,
  spread = 1,
  notch = 0,
}: {
  middle: number;
  sides: number;
  width: number;
  softness: number;
  lean?: number;
  spread?: number;
  notch?: number;
}): Point[] {
  const origin = { x: 120, y: 132 };
  const r = 80;
  const side = 40 * spread;
  const tips: [number, number][] = [
    [0, 0.5 * middle],
    [-side, 0.32 * sides],
    [side, 0.32 * sides],
  ];
  const points = trace(
    origin,
    [
      (_ux, _uy, angle) => {
        const degrees = ((((angle + Math.PI / 2) * 180) / Math.PI + 540) % 360) - 180;
        let radius = r;
        for (const dip of [-side / 2, side / 2]) {
          const x = Math.abs(degrees - dip) / (side * 0.5);
          if (x < 1) radius -= r * notch * Math.cos((x * Math.PI) / 2) ** 2;
        }
        for (const [tip, height] of tips) {
          const x = Math.abs(degrees - tip) / (24 * width);
          if (x < 1) radius = Math.max(radius, r + r * height * (1 - x * x) ** 1.5);
        }
        return radius;
      },
    ],
    softness / 2,
  );
  if (!lean) return points;
  const { top } = boundsOf(points);
  const from = origin.y - r * 0.7;
  return points.map((p) => {
    const k = Math.max(0, Math.min(1, (from - p.y) / (from - top)));
    return { x: p.x + lean * 10 * k ** 1.3, y: p.y + Math.abs(lean) * 2 * k * k };
  });
}

/** A hexagon, narrower at the top, with a round ear on each upper corner. */
export function catHead(p: {
  topWidth: number;
  bottomWidth: number;
  waist: number;
  rounding: number;
  corner: number;
  earGap: number;
  earSize: number;
  earHeight: number;
  softness: number;
}): Point[] {
  const origin = { x: 120, y: 132 };
  const height = 70;
  const width = 98;
  const top = width * p.topWidth;
  const bottom = width * p.bottomWidth;
  const waist = height * p.waist;
  const hexagon = roundedPolygon(
    [
      { x: -top, y: -height },
      { x: top, y: -height },
      { x: width, y: waist },
      { x: bottom, y: height },
      { x: -bottom, y: height },
      { x: -width, y: waist },
    ],
    p.rounding,
    p.corner,
  );
  const r = 30 * p.earSize;
  const y = -height + 8 - 26 * p.earHeight + r * 0.2;
  return trace(
    origin,
    [polygon(hexagon), circle(-width * p.earGap, y, r), circle(width * p.earGap, y, r)],
    p.softness,
  );
}

/** Pulls the straight sides of `hull` in toward the parts by `waist`, then rounds the joins. */
function waisted(origin: Point, parts: Part[], hull: Point[], waist: number, softness: number) {
  const filled = trace(origin, [...parts, polygon(hull)]);
  return smoothPoints(between(filled, trace(origin, parts), waist), softness, 2);
}

/** A small bulb over a big one; upside down it is the alien. */
export function pear(p: {
  length: number;
  topSize: number;
  bottomSize: number;
  waist: number;
  softness: number;
}): Point[] {
  const y = -62 * p.length;
  const top = 40 * p.topSize;
  const bottom = 66 * p.bottomSize;
  return waisted(
    { x: 120, y: 140 },
    [circle(0, y, top), circle(0, 14, bottom)],
    convexHull([...ring(0, y, top, top, 96), ...ring(0, 14, bottom, bottom, 96)]),
    p.waist,
    p.softness,
  );
}

/** A round dome over a wide flat base. */
export function helmet(p: {
  topSize: number;
  bottomWidth: number;
  bottomHeight: number;
  gap: number;
  waist: number;
  softness: number;
}): Point[] {
  const y = -44 * p.gap;
  const r = 58 * p.topSize;
  const a = 98 * p.bottomWidth;
  const b = 50 * p.bottomHeight;
  const base: Part = (ux, uy) => {
    const A = (ux * ux) / (a * a) + (uy * uy) / (b * b);
    const B = (-2 * 22 * uy) / (b * b);
    const root = B * B - 4 * A * ((22 * 22) / (b * b) - 1);
    return root < 0 ? -1 : (-B + Math.sqrt(root)) / (2 * A);
  };
  return waisted(
    { x: 120, y: 140 },
    [circle(0, y, r), base],
    convexHull([...ring(0, y, r, r, 120), ...ring(0, 22, a, b, 120)]),
    p.waist,
    p.softness,
  );
}

/** A half circle on a flat bottom: `wall` adds straight sides, `belly` bulges the bottom. */
export function dome(wall: number, belly: number, softness: number): Point[] {
  const r = 100;
  const points: Point[] = [];
  for (let i = 0; i <= 120; i++) {
    const a = Math.PI + (Math.PI * i) / 120;
    points.push({ x: CENTER + Math.cos(a) * r, y: CENTER + Math.sin(a) * r });
  }
  for (let i = 1; i <= 20; i++) points.push({ x: CENTER + r, y: CENTER + (r * wall * i) / 20 });
  for (let i = 1; i < 80; i++) {
    const x = r - (2 * r * i) / 80;
    points.push({ x: CENTER + x, y: CENTER + r * wall + r * belly * (1 - (x / r) ** 2) });
  }
  for (let i = 0; i < 20; i++) {
    points.push({ x: CENTER - r, y: CENTER + r * wall * (1 - i / 20) });
  }
  const around = points.map((point, index) =>
    line(point, points[(index + 1) % points.length] ?? point),
  );
  return smoothPoints(sampled(around), softness, 3);
}

/** A cubic curve as points, without its last one. */
const curve = (a: Point, b: Point, c: Point, d: Point, count = 24): Point[] =>
  Array.from({ length: count }, (_, index) => {
    const t = index / count;
    const s = 1 - t;
    const mix = (p: number, q: number, r: number, e: number) =>
      s * s * s * p + 3 * s * s * t * q + 3 * s * t * t * r + t * t * t * e;
    return { x: mix(a.x, b.x, c.x, d.x), y: mix(a.y, b.y, c.y, d.y) };
  });

/** The right half of an outline, from its top to its bottom, closed with its mirror image. */
function mirrored(half: readonly Point[], softness: number): Point[] {
  const right = half.map((p) => ({ x: CENTER + p.x, y: CENTER + p.y }));
  const left = half
    .filter((p) => p.x > 0.01)
    .map((p) => ({ x: CENTER - p.x, y: CENTER + p.y }))
    .reverse();
  const points = [...right, ...left];
  return smoothPoints(
    sampled(points.map((p, index) => line(p, points[(index + 1) % points.length] ?? p))),
    softness,
    3,
  );
}

/** A crest: a low peak on top, full sides and a round tip. */
export function shield(p: {
  topWidth: number;
  bottomWidth: number;
  length: number;
  softness: number;
}): Point[] {
  const w = 90 * p.topWidth;
  const belly = 90 * p.bottomWidth;
  const tip = 108 * p.length;
  return mirrored(
    [
      ...curve({ x: 0, y: -104 }, { x: w * 0.3, y: -92 }, { x: w * 0.6, y: -86 }, { x: w, y: -84 }),
      { x: w, y: -84 },
      ...curve({ x: w, y: -10 }, { x: belly, y: 44 }, { x: belly * 0.62, y: 82 }, { x: 0, y: tip }),
      { x: 0, y: tip },
    ],
    p.softness,
  );
}

/** A cut gem: flat on top, widest above the middle and a round point below. */
export function gem(p: { topWidth: number; height: number; rounding: number }): Point[] {
  const table = 100 * p.topWidth;
  const top = -100 * p.height;
  const vertices = [
    { x: -table, y: top },
    { x: table, y: top },
    { x: 100, y: -18 },
    { x: 0, y: 100 },
    { x: -100, y: -18 },
  ].map((v) => ({ x: CENTER + v.x, y: CENTER + v.y }));
  return smoothPoints(roundedPolygon(vertices, p.rounding), 3, 3);
}

/** A broad forehead with a horn curving up at each side, over a narrower muzzle. */
export function bull(p: {
  hornLength: number;
  hornWidth: number;
  bottomWidth: number;
  softness: number;
}): Point[] {
  const out = 78 + 42 * p.hornLength;
  const tip = -56 - 46 * p.hornLength;
  const thick = 30 * p.hornWidth;
  const jaw = 70 * p.bottomWidth;
  return mirrored(
    [
      ...curve({ x: 0, y: -70 }, { x: 22, y: -71 }, { x: 40, y: -69 }, { x: 54, y: -62 }),
      ...curve(
        { x: 54, y: -62 },
        { x: out - thick * 1.1, y: -58 },
        { x: out - thick * 0.9, y: -72 },
        { x: out - thick * 0.75, y: tip },
      ),
      ...curve(
        { x: out - thick * 0.75, y: tip },
        { x: out - thick * 0.5, y: tip - 12 },
        { x: out - thick * 0.1, y: tip - 8 },
        { x: out, y: tip + 8 },
        12,
      ),
      ...curve(
        { x: out, y: tip + 8 },
        { x: out + 10, y: -52 },
        { x: out - 8, y: -24 },
        { x: 84, y: -18 },
      ),
      ...curve({ x: 84, y: -18 }, { x: 88, y: 14 }, { x: 74, y: 26 }, { x: jaw, y: 44 }),
      ...curve({ x: jaw, y: 44 }, { x: jaw + 10, y: 84 }, { x: 40, y: 100 }, { x: 0, y: 100 }),
      { x: 0, y: 100 },
    ],
    p.softness,
  );
}

/** A big round head over arms that fan out below it. */
export function octopus(p: {
  arms: number;
  armLength: number;
  topSize: number;
  spread: number;
  softness: number;
}): Point[] {
  const r = 84 * p.topSize;
  const arms = Array.from({ length: p.arms }, (_, index) => {
    const turn = (index / (p.arms - 1)) * 2 - 1;
    const angle = turn * 70 * p.spread * (Math.PI / 180);
    const reach = (88 + 18 * Math.abs(turn)) * p.armLength;
    const x = Math.sin(angle) * reach;
    const y = Math.cos(angle) * reach;
    const thick = 100 / (p.arms + 0.4);
    return polygon(
      convexHull([
        ...ring(x * 0.2, y * 0.2, thick, thick, 40),
        ...ring(x, y, thick * 0.92, thick * 0.92, 40),
      ]),
    );
  });
  return trace({ x: 120, y: 140 }, [circle(0, -44, r), ...arms], p.softness);
}

/** The plain head: a superellipse, 160 points around. */
export const PLAIN_HEAD: readonly Point[] = Array.from({ length: 160 }, (_, index) => {
  const t = (index * 2 * Math.PI) / 160;
  const reach = (value: number) => 100 * Math.sign(value) * Math.abs(value) ** (2 / 3.15);
  return { x: CENTER + reach(Math.sin(t)), y: CENTER - reach(Math.cos(t)) };
});

/** The outline pushed onto the superellipse of its own frame: 2 is an ellipse, 10 nearly a box. */
export function superellipse(points: readonly Point[], power: number): Point[] {
  const frame = boundsOf(points);
  return points.map((p) => {
    const a = Math.atan2(p.y - frame.y, p.x - frame.x);
    const x = Math.abs(Math.cos(a)) / (frame.width / 2);
    const y = Math.abs(Math.sin(a)) / (frame.height / 2);
    const r = 1 / (x ** power + y ** power) ** (1 / power);
    return { x: frame.x + Math.cos(a) * r, y: frame.y + Math.sin(a) * r };
  });
}

export const mixed = between;

/** Makes a head a tenth shorter, which leaves room for the antenna; its cheeks keep their curve. */
export function flattened(points: readonly Point[]): Point[] {
  const { top, bottom, height, y: middle } = boundsOf(points);
  const inset = height * 0.05;
  const ease = (t: number) => t * t * (3 - 2 * t);
  return points.map((p) => {
    const side = p.y < middle ? 1 : -1;
    const lock = side > 0 ? top + height * 0.4 : bottom - height * 0.4;
    const t = Math.min(1, Math.abs(p.y - middle) / Math.max(0.001, Math.abs(lock - middle)));
    return { x: p.x, y: p.y + side * inset * ease(t) };
  });
}

export const topOf = (points: readonly Point[]) => boundsOf(points).top;

export const pathOf = (points: readonly Point[]): string =>
  `M${points.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join("L")}Z`;
