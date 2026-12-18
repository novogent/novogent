// Path data in a 0 0 100 100 box, written with absolute commands only so the body outlines can be
// measured (./outline.ts) and every renderer, web or native, draws the same strings.

const num = (value: number) => {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? "0" : String(rounded);
};

/** Path data with its numbers rounded to two places: p`M${x} ${y}`. */
export function p(parts: TemplateStringsArray, ...values: number[]): string {
  let out = parts[0] ?? "";
  values.forEach((value, index) => {
    out += num(value) + (parts[index + 1] ?? "");
  });
  return out;
}

export const circle = (cx: number, cy: number, r: number) =>
  p`M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`;

export const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  p`M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;

/** A rectangle with corners rounded by `r`, at most half its shorter side. */
export function rect(x: number, y: number, w: number, h: number, r = 0): string {
  const k = Math.min(r, w / 2, h / 2);
  if (k <= 0) return p`M${x} ${y}H${x + w}V${y + h}H${x}Z`;
  return p`M${x + k} ${y}H${x + w - k}A${k} ${k} 0 0 1 ${x + w} ${y + k}V${y + h - k}A${k} ${k} 0 0 1 ${x + w - k} ${y + h}H${x + k}A${k} ${k} 0 0 1 ${x} ${y + h - k}V${y + k}A${k} ${k} 0 0 1 ${x + k} ${y}Z`;
}

/** A polygon whose corners are rounded by a share (0-0.5) of each side. */
export function softPolygon(points: readonly (readonly [number, number])[], share: number): string {
  const at = (index: number) => points[(index + points.length) % points.length] ?? [0, 0];
  const toward = (from: readonly [number, number], to: readonly [number, number]) =>
    [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share] as const;
  let d = "";
  points.forEach((corner, index) => {
    const [ax, ay] = toward(corner, at(index - 1));
    const [bx, by] = toward(corner, at(index + 1));
    d += index === 0 ? p`M${ax} ${ay}` : p`L${ax} ${ay}`;
    d += p`Q${corner[0]} ${corner[1]} ${bx} ${by}`;
  });
  return `${d}Z`;
}
