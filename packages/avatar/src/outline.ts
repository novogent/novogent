type Point = readonly [number, number];

/** Points on the cubic Bezier from `from` via `a` and `b` to `end`, at `steps` even steps of t. */
export function cubicPoints(from: Point, a: Point, b: Point, end: Point, steps: number): Point[] {
  const points: Point[] = [];
  for (let step = 1; step <= steps; step += 1) {
    const t = step / steps;
    const u = 1 - t;
    points.push([
      u * u * u * from[0] + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t * t * t * end[0],
      u * u * u * from[1] + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t * t * t * end[1],
    ]);
  }
  return points;
}

/**
 * A body path (absolute M, L, C, Q and Z only) as a closed polyline, so the anchors where parts sit
 * are measured from the drawing instead of typed beside it.
 */
export function outline(d: string): Point[] {
  const tokens = d.match(/[MLCQZ]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const points: Point[] = [];
  let at: Point = [0, 0];
  let index = 0;
  const next = () => Number(tokens[index++]);
  const pair = (): Point => [next(), next()];
  while (index < tokens.length) {
    const command = tokens[index++];
    if (command === "M" || command === "L") {
      at = pair();
      points.push(at);
    } else if (command === "C") {
      const [a, b, end] = [pair(), pair(), pair()];
      points.push(...cubicPoints(at, a, b, end, 24));
      at = end;
    } else if (command === "Q") {
      const [a, end] = [pair(), pair()];
      for (let step = 1; step <= 16; step += 1) {
        const t = step / 16;
        const u = 1 - t;
        points.push([
          u * u * at[0] + 2 * u * t * a[0] + t * t * end[0],
          u * u * at[1] + 2 * u * t * a[1] + t * t * end[1],
        ]);
      }
      at = end;
    } else if (command !== "Z") {
      throw new Error(`A body path takes M, L, C, Q and Z only, not ${command}`);
    }
  }
  return points;
}

/** Where the outline crosses the line `axis` = `value` (0: x, 1: y), on the other axis. */
function crossings(points: readonly Point[], axis: 0 | 1, value: number): number[] {
  const other = axis === 0 ? 1 : 0;
  const found: number[] = [];
  points.forEach((a, index) => {
    const b = points[(index + 1) % points.length] ?? a;
    if ((a[axis] - value) * (b[axis] - value) > 0 || a[axis] === b[axis]) return;
    const t = (value - a[axis]) / (b[axis] - a[axis]);
    found.push(a[other] + (b[other] - a[other]) * t);
  });
  return found;
}

/** Half the body's width at height `y`; 0 where the line misses it. */
export function halfWidth(points: readonly Point[], y: number): number {
  const xs = crossings(points, 1, y);
  return xs.length < 2 ? 0 : (Math.max(...xs) - Math.min(...xs)) / 2;
}

/** The body's top and bottom edges on the line x = 50. */
export function centreSpan(points: readonly Point[]): { top: number; bottom: number } {
  const ys = crossings(points, 0, 50);
  return { top: Math.min(...ys), bottom: Math.max(...ys) };
}
