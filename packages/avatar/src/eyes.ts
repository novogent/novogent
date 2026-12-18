import type { Expression, Shape } from "./drawing.ts";
import type { AvatarEyes } from "./parts.ts";
import { circle, ellipse, p, rect, softPolygon } from "./path.ts";

/**
 * One eye centred on (cx, cy) at scale k. `inward` is +1 for the left eye, whose nose side is to
 * the right, and -1 for the right one. Happy and closed eyes look the same in every style.
 */
export function eyeShapes(
  style: AvatarEyes,
  expression: Expression,
  cx: number,
  cy: number,
  k: number,
  inward: 1 | -1,
): Shape[] {
  if (expression === "happy") return [arc(cx, cy, k, -5.6, 2)];
  if (expression === "closed") {
    return [
      {
        d: p`M${cx - 4.4 * k} ${cy}Q${cx} ${cy + 4.2 * k} ${cx + 4.4 * k} ${cy}`,
        stroke: "eye",
        width: 2.6 * k,
      },
    ];
  }
  switch (style) {
    case "pill":
      return [{ d: rect(cx - 3 * k, cy - 6 * k, 6 * k, 12 * k, 3 * k), fill: "eye" }];
    case "dot":
      return [{ d: circle(cx, cy, 4.6 * k), fill: "eye" }];
    case "round":
      return [
        { d: circle(cx, cy, 5.6 * k), fill: "eye" },
        { d: circle(cx + 1.9 * k, cy - 2.1 * k, 1.7 * k), fill: "glint" },
      ];
    case "bean":
      return [
        { d: ellipse(cx, cy, 4.3 * k, 6.3 * k), fill: "eye" },
        { d: circle(cx + 1.4 * k, cy - 2.7 * k, 1.4 * k), fill: "glint" },
      ];
    case "square":
      return [{ d: rect(cx - 4 * k, cy - 4 * k, 8 * k, 8 * k, 2.2 * k), fill: "eye" }];
    case "line":
      return [{ d: rect(cx - 4.6 * k, cy - 1.9 * k, 9.2 * k, 3.8 * k, 1.9 * k), fill: "eye" }];
    case "focused": {
      const outer = cx - 3.4 * k * inward;
      const inner = cx + 3.4 * k * inward;
      return [
        {
          d: softPolygon(
            [
              [outer, cy - 6 * k],
              [inner, cy - 2.2 * k],
              [inner, cy + 5 * k],
              [outer, cy + 5 * k],
            ],
            0.32,
          ),
          fill: "eye",
        },
      ];
    }
    case "sleepy":
      return [
        {
          d: p`M${cx - 5 * k} ${cy - 1 * k}H${cx + 5 * k}A${5 * k} ${5 * k} 0 0 1 ${cx - 5 * k} ${cy - 1 * k}Z`,
          fill: "eye",
        },
      ];
    case "smile":
      return [arc(cx, cy, k, -5.6, 2)];
    case "heart":
      return [
        {
          d: p`M${cx} ${cy + 5 * k}C${cx - 1 * k} ${cy + 4 * k} ${cx - 6 * k} ${cy + 1 * k} ${cx - 6 * k} ${cy - 2.2 * k}C${cx - 6 * k} ${cy - 5 * k} ${cx - 3.8 * k} ${cy - 6 * k} ${cx - 2.4 * k} ${cy - 6 * k}C${cx - 1 * k} ${cy - 6 * k} ${cx} ${cy - 5 * k} ${cx} ${cy - 4 * k}C${cx} ${cy - 5 * k} ${cx + 1 * k} ${cy - 6 * k} ${cx + 2.4 * k} ${cy - 6 * k}C${cx + 3.8 * k} ${cy - 6 * k} ${cx + 6 * k} ${cy - 5 * k} ${cx + 6 * k} ${cy - 2.2 * k}C${cx + 6 * k} ${cy + 1 * k} ${cx + 1 * k} ${cy + 4 * k} ${cx} ${cy + 5 * k}Z`,
          fill: "eye",
        },
      ];
  }
}

/** A curved eye, its peak `rise` above and its ends `drop` below the centre. */
function arc(cx: number, cy: number, k: number, rise: number, drop: number): Shape {
  return {
    d: p`M${cx - 4.4 * k} ${cy + drop * k}Q${cx} ${cy + rise * k} ${cx + 4.4 * k} ${cy + drop * k}`,
    stroke: "eye",
    width: 2.8 * k,
  };
}

/**
 * A brow over an eye: worried raises its inner end; intent sits it lower and dips the inner end
 * only slightly, which reads as focus rather than anger.
 */
export function browShape(
  mood: "worried" | "intent",
  cx: number,
  cy: number,
  k: number,
  inward: 1 | -1,
): Shape {
  const [outer, inner] = mood === "worried" ? [8.8, 11.2] : [10, 9.2];
  return {
    d: p`M${cx - 4.2 * k * inward} ${cy - outer * k}L${cx + 4.2 * k * inward} ${cy - inner * k}`,
    stroke: "eye",
    width: 2.2 * k,
  };
}
