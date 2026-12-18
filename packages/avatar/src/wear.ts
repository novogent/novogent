import type { Anchors } from "./bodies.ts";
import type { Shape, Wear } from "./drawing.ts";
import type { AvatarFacewear, AvatarHeadwear, AvatarNeckwear } from "./parts.ts";
import { circle, ellipse, p, rect } from "./path.ts";

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Nothing worn reaches above this line, so the state ring around the face stays clear. */
const CEILING = 4;

// Hats are drawn around their band's centre at (0, 0), for a body 17.5 wide on each side there, and
// grow or shrink with the body; `height` is how far one rises above its band.
interface Hat {
  height: number;
  shapes: Shape[];
  tilt?: number;
}

const HATS: Partial<Record<AvatarHeadwear, Hat>> = {
  "chef-hat": {
    height: 32,
    shapes: [
      {
        d: "M-16 2V-8C-24 -8 -25 -20 -16 -21C-15 -29 -5 -32 0 -27C5 -32 15 -29 16 -21C25 -20 24 -8 16 -8V2Z",
        fill: "paper",
        edge: true,
      },
      { d: "M-16 -4H16", stroke: "ink", width: 1.4, opacity: 0.14 },
      { d: "M-6 -9V-16M6 -9V-16", stroke: "ink", width: 1.2, opacity: 0.1 },
    ],
  },
  "hard-hat": {
    height: 25,
    shapes: [
      { d: "M-22 0C-22 -17 -12 -24 0 -24C12 -24 22 -17 22 0Z", fill: "gold", edge: true },
      { d: rect(-4, -23.4, 8, 22, 2), fill: "ink", opacity: 0.1 },
      { d: rect(-29, -3, 58, 7, 3.5), fill: "gold", edge: true },
      { d: rect(-29, 1.4, 58, 2.6, 1.3), fill: "ink", opacity: 0.08 },
    ],
  },
  "grad-cap": {
    height: 22,
    shapes: [
      { d: "M-17 -11L-17 1C-6 4 6 4 17 1L17 -11Z", fill: "ink", edge: true },
      { d: "M-29 -12L0 -21L29 -12L0 -3Z", fill: "ink", edge: true },
      { d: "M-29 -12L0 -21L29 -12L0 -3Z", fill: "paper", opacity: 0.1 },
      { d: circle(0, -12, 1.9), fill: "gold" },
      { d: "M0 -12L21 -9.5L21 1", stroke: "gold", width: 1.4 },
      { d: rect(19.2, 0, 3.6, 7.5, 1.2), fill: "gold" },
    ],
  },
  beret: {
    height: 22,
    tilt: -6,
    shapes: [
      {
        d: "M-21 -1C-27 -6 -21 -17 -3 -18C15 -19 27 -11 23 -3C21 1 -15 3 -21 -1Z",
        fill: "pop",
        edge: true,
      },
      { d: "M-20 -2C-10 1.5 12 1 22 -3.5C21 -0.5 -12 2.2 -20 -2Z", fill: "ink", opacity: 0.15 },
      { d: circle(1, -19.6, 2), fill: "pop" },
    ],
  },
  beanie: {
    height: 27,
    shapes: [
      { d: "M-19 -5C-19 -22 19 -22 19 -5Z", fill: "pop", edge: true },
      { d: rect(-21, -8, 42, 10, 4), fill: "pop", edge: true },
      { d: rect(-21, -8, 42, 10, 4), fill: "ink", opacity: 0.14 },
      {
        d: "M-14 -6V0M-7 -6V0M0 -6V0M7 -6V0M14 -6V0",
        stroke: "ink",
        width: 1.3,
        opacity: 0.16,
      },
      { d: circle(0, -21.5, 5), fill: "pop", edge: true },
      { d: circle(0, -21.5, 5), fill: "paper", opacity: 0.2 },
    ],
  },
  cap: {
    height: 24,
    shapes: [
      { d: "M-20 0C-20 -16 -11 -22 0 -22C11 -22 20 -16 20 0Z", fill: "pop", edge: true },
      {
        d: "M0 -22V-2M-9 -20.5C-12 -14 -12 -7 -11 -1M9 -20.5C12 -14 12 -7 11 -1",
        stroke: "ink",
        width: 1.2,
        opacity: 0.14,
      },
      { d: circle(0, -22, 2.2), fill: "pop", edge: true },
      { d: "M-22 -1C-14 7 14 7 22 -1C13 2 -13 2 -22 -1Z", fill: "pop", edge: true },
      { d: "M-22 -1C-14 7 14 7 22 -1C13 2 -13 2 -22 -1Z", fill: "ink", opacity: 0.22 },
    ],
  },
  "captain-hat": {
    height: 26,
    shapes: [
      { d: "M-22 -9C-28 -15 -18 -25 0 -25C18 -25 28 -15 22 -9Z", fill: "paper", edge: true },
      { d: rect(-18.5, -10.5, 37, 8.5, 1.5), fill: "ink", edge: true },
      { d: "M-20 -3C-12 5 12 5 20 -3Z", fill: "ink", edge: true },
      { d: circle(0, -16, 3.4), fill: "gold" },
      { d: "M-9.5 -16H-5M5 -16H9.5", stroke: "gold", width: 1.6 },
    ],
  },
  "top-hat": {
    height: 30,
    shapes: [
      { d: "M-14 -3L-15.5 -29C-6 -31 6 -31 15.5 -29L14 -3Z", fill: "ink", edge: true },
      { d: "M-14.4 -10.5H14.4L14.1 -4.5H-14.1Z", fill: "pop" },
      { d: rect(-23, -4.5, 46, 6, 3), fill: "ink", edge: true },
    ],
  },
  crown: {
    height: 25,
    shapes: [
      { d: "M-17 0L-20 -18L-9.5 -9L0 -22L9.5 -9L20 -18L17 0Z", fill: "gold", edge: true },
      { d: rect(-17.4, -4, 34.8, 4), fill: "ink", opacity: 0.1 },
      { d: circle(-20, -18, 2.4), fill: "gold" },
      { d: circle(0, -22, 2.6), fill: "gold" },
      { d: circle(20, -18, 2.4), fill: "gold" },
      { d: circle(0, -8, 2.6), fill: "pop" },
    ],
  },
  "wizard-hat": {
    height: 38,
    shapes: [
      { d: "M-25 0C-16 6 16 6 25 0C16 -5 -16 -5 -25 0Z", fill: "pop", edge: true },
      { d: "M-14 -2C-11 -14 -4 -28 9 -37C7 -25 11 -13 14 -2Z", fill: "pop", edge: true },
      { d: "M-13.2 -6.5C-4 -4.5 4 -4.5 13.2 -6.5L14 -2C4 0 -4 0 -14 -2Z", fill: "gold" },
      {
        d: "M-1 -22.5L0.2 -19.2L3.5 -18L0.2 -16.8L-1 -13.5L-2.2 -16.8L-5.5 -18L-2.2 -19.2Z",
        fill: "gold",
      },
    ],
  },
  "party-hat": {
    height: 33,
    tilt: 10,
    shapes: [
      { d: "M-13 0L0 -28L13 0Z", fill: "pop", edge: true },
      { d: circle(-4, -7, 2.1), fill: "gold" },
      { d: circle(5, -12, 1.9), fill: "gold" },
      { d: circle(-1, -18, 1.6), fill: "gold" },
      { d: circle(0, -29, 3.8), fill: "gold", edge: true },
    ],
  },
};

/** The scale that fits a part made for a body 17.5 wide to this one, kept below the ceiling. */
const fit = (a: Anchors, height: number, from = a.hat.y) =>
  Math.min(clamp(a.hat.w / 17.5, 0.9, 1.4), (from - CEILING) / height);

function hat(a: Anchors, drawn: Hat): Wear {
  const s = fit(a, drawn.height);
  const tilt = drawn.tilt ? ` rotate(${drawn.tilt})` : "";
  return {
    front: [
      {
        transform: `translate(50 ${round(a.hat.y)}) scale(${round(s)})${tilt}`,
        shapes: drawn.shapes,
      },
    ],
  };
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/** What a Bot wears on its head, placed on this body. */
export function headwear(item: AvatarHeadwear, a: Anchors): Wear {
  const drawn = HATS[item];
  if (drawn) return hat(a, drawn);
  const { x: ex, y: ey } = a.ear;
  switch (item) {
    case "headset":
      return {
        front: [
          {
            shapes: [
              {
                d: p`M${50 - ex - 1} ${ey - 8}C${50 - ex - 1} ${a.top - 14} ${50 + ex + 1} ${a.top - 14} ${50 + ex + 1} ${ey - 8}`,
                stroke: "ink",
                width: 4.4,
              },
              { d: rect(50 - ex - 6.5, ey - 10, 11, 20, 5.5), fill: "ink", edge: true },
              { d: rect(50 + ex - 4.5, ey - 10, 11, 20, 5.5), fill: "ink", edge: true },
              {
                d: p`M${50 + ex + 1} ${ey + 8}C${50 + ex + 1} ${ey + 18} ${50 + ex - 8} ${ey + 21} ${50 + ex - 14} ${ey + 20}`,
                stroke: "ink",
                width: 2.4,
              },
              { d: circle(50 + ex - 15, ey + 20, 3.4), fill: "ink", edge: true },
            ],
          },
        ],
      };
    case "headphones":
      return {
        front: [
          {
            shapes: [
              {
                d: p`M${50 - ex - 2} ${ey - 9}C${50 - ex - 2} ${a.top - 15} ${50 + ex + 2} ${a.top - 15} ${50 + ex + 2} ${ey - 9}`,
                stroke: "ink",
                width: 5,
              },
              { d: rect(50 - ex - 1.5, ey - 9, 4, 18, 2), fill: "ink" },
              { d: rect(50 + ex - 2.5, ey - 9, 4, 18, 2), fill: "ink" },
              { d: rect(50 - ex - 9, ey - 12, 9, 24, 4.5), fill: "pop", edge: true },
              { d: rect(50 + ex, ey - 12, 9, 24, 4.5), fill: "pop", edge: true },
            ],
          },
        ],
      };
    case "headband": {
      const bottom = a.eyes.y - 6.5 * a.eyes.k - 3.5;
      const top = Math.max(a.top + 2, bottom - 7);
      return {
        front: [
          {
            clip: true,
            shapes: [
              { d: rect(0, top, 100, bottom - top), fill: "pop" },
              {
                d: rect(0, top + (bottom - top) / 2 - 0.9, 100, 1.8),
                fill: "paper",
                opacity: 0.85,
              },
            ],
          },
        ],
      };
    }
    case "pencil": {
      const s = clamp(a.hat.w / 16, 1, 1.4);
      return {
        back: [
          {
            transform: `translate(${round(50 + a.hat.w * 0.7)} ${round(a.hat.y - 3)}) rotate(130) scale(${round(s)})`,
            shapes: [
              { d: rect(-21, -2.8, 4.5, 5.6, 1.6), fill: "pop" },
              { d: rect(-17, -2.8, 3.2, 5.6), fill: "metal" },
              { d: rect(-14, -2.8, 20, 5.6), fill: "gold", edge: true },
              { d: "M-14 0H6", stroke: "ink", width: 1, opacity: 0.15 },
              { d: "M6 -2.8L12 0L6 2.8Z", fill: "paper" },
              { d: "M10.2 -0.9L12 0L10.2 0.9Z", fill: "ink" },
            ],
          },
        ],
      };
    }
    case "bow": {
      const s = clamp(a.hat.w / 17, 0.95, 1.3);
      return {
        front: [
          {
            transform: `translate(${round(50 + a.hat.w * 0.55)} ${round(a.hat.y - 1)}) rotate(-18) scale(${round(s)})`,
            shapes: [
              { d: "M0 0C-3 -7 -11 -9 -11.5 -2C-12 4.5 -4 4 0 0Z", fill: "pop", edge: true },
              { d: "M0 0C3 -7 11 -9 11.5 -2C12 4.5 4 4 0 0Z", fill: "pop", edge: true },
              { d: "M-1 1L-5 9L-1.5 8L0 2.5ZM1 1L5 9L1.5 8L0 2.5Z", fill: "pop" },
              { d: circle(0, 0, 2.8), fill: "pop" },
              { d: circle(0, 0, 2.8), fill: "ink", opacity: 0.2 },
            ],
          },
        ],
      };
    }
    case "sprout":
      return {
        front: [
          {
            transform: `translate(50 ${round(a.top)}) scale(${round(fit(a, 22, a.top))})`,
            shapes: [
              { d: "M0 3C0 -2 -0.5 -7 1 -12", stroke: "leaf", width: 2.6 },
              {
                d: "M0.6 -11C-3 -19 -12 -20 -15 -14C-9 -9.5 -3.5 -9 0.6 -11Z",
                fill: "leaf",
                edge: true,
              },
              {
                d: "M1 -12C4.5 -21 14 -23 17 -17C11.5 -11.5 5.5 -10.5 1 -12Z",
                fill: "leaf",
                edge: true,
              },
              {
                d: "M0 -11.2Q-6 -13 -12 -14M1.4 -12.2Q7.5 -15 14 -16.8",
                stroke: "ink",
                width: 1,
                opacity: 0.12,
              },
            ],
          },
        ],
      };
    case "antenna":
      return {
        front: [
          {
            transform: `translate(50 ${round(a.top)}) scale(${round(fit(a, 20, a.top))})`,
            shapes: [
              { d: "M0 2V-12", stroke: "ink", width: 2.4 },
              { d: circle(0, -15.5, 4.3), fill: "gold", edge: true },
              { d: circle(1.4, -17, 1.3), fill: "paper", opacity: 0.8 },
            ],
          },
        ],
      };
    default:
      return {};
  }
}

/** What a Bot wears over its eyes or on its cheeks, placed on this body. */
export function facewear(item: AvatarFacewear, a: Anchors): Wear {
  const { y, gap, k, side } = a.eyes;
  const lx = 50 - gap;
  const rx = 50 + gap;
  const r = 8.4 * k;
  const temples = (from: number): Shape[] =>
    side - from > 1.5
      ? [
          {
            d: p`M${50 - from} ${y - 1}L${50 - side + 0.6} ${y - 3}M${50 + from} ${y - 1}L${50 + side - 0.6} ${y - 3}`,
            stroke: "ink",
            width: 2,
          },
        ]
      : [];
  switch (item) {
    case "glasses":
      return {
        front: [
          {
            shapes: [
              ...temples(gap + r),
              { d: circle(lx, y, r), fill: "paper", opacity: 0.22 },
              { d: circle(rx, y, r), fill: "paper", opacity: 0.22 },
              { d: circle(lx, y, r), stroke: "ink", width: 2.4 },
              { d: circle(rx, y, r), stroke: "ink", width: 2.4 },
              ...(gap > r + 0.5
                ? [
                    {
                      d: p`M${lx + r} ${y - 1}Q50 ${y - 3.5} ${rx - r} ${y - 1}`,
                      stroke: "ink" as const,
                      width: 2.2,
                    },
                  ]
                : []),
            ],
          },
        ],
      };
    case "square-glasses": {
      const h = r * 0.84;
      return {
        front: [
          {
            shapes: [
              ...temples(gap + r),
              { d: rect(lx - r, y - h, 2 * r, 2 * h, 2.8 * k), fill: "paper", opacity: 0.22 },
              { d: rect(rx - r, y - h, 2 * r, 2 * h, 2.8 * k), fill: "paper", opacity: 0.22 },
              { d: rect(lx - r, y - h, 2 * r, 2 * h, 2.8 * k), stroke: "ink", width: 2.4 },
              { d: rect(rx - r, y - h, 2 * r, 2 * h, 2.8 * k), stroke: "ink", width: 2.4 },
              ...(gap > r + 0.5
                ? [{ d: p`M${lx + r} ${y - 2}H${rx - r}`, stroke: "ink" as const, width: 2.2 }]
                : []),
            ],
          },
        ],
      };
    }
    case "monocle":
      return {
        front: [
          {
            clip: true,
            shapes: [
              {
                d: p`M${rx + r * 0.72} ${y + r * 0.72}Q${rx + r * 0.6} ${y + 15} ${50 + side} ${y + 12}`,
                stroke: "gold",
                width: 1.1,
              },
            ],
          },
          {
            shapes: [
              { d: circle(rx, y, r * 1.05), fill: "paper", opacity: 0.22 },
              { d: circle(rx, y, r * 1.05), stroke: "gold", width: 2.2 },
            ],
          },
        ],
      };
    case "goggles": {
      const g = 8.8 * k;
      return {
        front: [
          { clip: true, shapes: [{ d: rect(0, y - 3.6 * k, 100, 7.2 * k), fill: "pop" }] },
          {
            shapes: [
              ...(gap > g
                ? [
                    {
                      d: rect(lx + g - 0.5, y - 1.6, 2 * (gap - g) + 1, 3.2),
                      fill: "metal" as const,
                    },
                  ]
                : []),
              { d: circle(lx, y, g), fill: "paper", opacity: 0.3 },
              { d: circle(rx, y, g), fill: "paper", opacity: 0.3 },
              { d: circle(lx, y, g), stroke: "metal", width: 3.2 },
              { d: circle(rx, y, g), stroke: "metal", width: 3.2 },
            ],
          },
        ],
      };
    }
    case "blush":
      return {
        front: [
          {
            clip: true,
            shapes: [
              {
                d: ellipse(lx - 5.4 * k, y + 7.6 * k, 4.4 * k, 2.7 * k),
                fill: "blush",
                opacity: 0.6,
              },
              {
                d: ellipse(rx + 5.4 * k, y + 7.6 * k, 4.4 * k, 2.7 * k),
                fill: "blush",
                opacity: 0.6,
              },
            ],
          },
        ],
      };
  }
}

/** What a Bot wears at its neck, placed on this body and kept on it. */
export function neckwear(item: AvatarNeckwear, a: Anchors): Wear {
  const t = clamp(a.neck.w / 24, 0.72, 1.05);
  const w = a.neck.w / t;
  const layer = (shapes: Shape[]): Wear => ({
    front: [
      { clip: true, transform: `translate(50 ${round(a.neck.y)}) scale(${round(t)})`, shapes },
    ],
  });
  switch (item) {
    case "bow-tie":
      return layer([
        {
          d: "M0 6L-14 -1.5Q-16 -2.5 -16 0V12Q-16 14.5 -14 13.5ZM0 6L14 -1.5Q16 -2.5 16 0V12Q16 14.5 14 13.5Z",
          fill: "ink",
          edge: true,
        },
        { d: rect(-4.2, 2, 8.4, 8, 2.8), fill: "ink", edge: true },
        { d: rect(-4.2, 2, 8.4, 8, 2.8), fill: "paper", opacity: 0.14 },
      ]);
    case "tie":
      return layer([
        { d: "M-3 4.5H3L5.6 16L0 21.5L-5.6 16Z", fill: "pop", edge: true },
        { d: "M-4 -1H4L3 4.5H-3Z", fill: "pop", edge: true },
        { d: "M-4 -1H4L3 4.5H-3Z", fill: "ink", opacity: 0.15 },
      ]);
    case "scarf":
      return layer([
        { d: rect(-60, -3, 120, 8.5), fill: "pop" },
        { d: "M-60 1.2H60", stroke: "ink", width: 1, opacity: 0.12 },
        { d: "M5 3L13.5 3.5L15 16.5L7.5 17Z", fill: "pop", edge: true },
        { d: "M5 3L13.5 3.5L15 16.5L7.5 17Z", fill: "ink", opacity: 0.12 },
        { d: "M8.5 17V19.5M11 16.9V19.4M13.5 16.7V19.2", stroke: "pop", width: 1.2 },
      ]);
    case "stethoscope":
      // Draped over the shoulders: the chest piece hangs on the left, the earpieces on the right.
      return layer([
        { d: "M-10 12C-11 3 -9 -4 0 -4.5C9 -4 11 3 10 8", stroke: "ink", width: 2.6 },
        { d: "M10 8L7.2 12.4M10 8L12.8 12.4", stroke: "ink", width: 2 },
        { d: circle(7, 12.8, 1.5), fill: "metal" },
        { d: circle(13, 12.8, 1.5), fill: "metal" },
        { d: circle(-10, 15, 4.2), fill: "metal", edge: true },
        { d: circle(-10, 15, 2), fill: "ink", opacity: 0.4 },
      ]);
    case "badge":
      return layer([
        { d: "M-12 -8L-3 5M12 -8L3 5", stroke: "pop", width: 2.2 },
        { d: rect(-2.2, 3.5, 4.4, 3, 1), fill: "metal" },
        { d: rect(-7, 5.5, 14, 12.5, 2), fill: "paper", edge: true },
        { d: "M-7 9.5V7.5Q-7 5.5 -5 5.5H5Q7 5.5 7 7.5V9.5Z", fill: "pop" },
        { d: rect(-4.6, 11, 4, 4.5, 1), fill: "ink", opacity: 0.25 },
        { d: "M1 12H4.6M1 14.5H3.8", stroke: "ink", width: 1, opacity: 0.25 },
      ]);
    case "whistle":
      return layer([
        { d: "M-11 -8L-1.5 6M11 -8L1.5 6", stroke: "pop", width: 1.6 },
        { d: rect(4, 6.2, 6, 3.4, 1), fill: "metal", edge: true },
        { d: rect(-5.5, 5.5, 11, 7.5, 3.75), fill: "metal", edge: true },
        { d: circle(-1, 9.25, 1.4), fill: "ink", opacity: 0.5 },
      ]);
    case "camera":
      return layer([
        {
          d: p`M${-w - 2} -12C-15 -2 -12 2 -10 4M${w + 2} -12C15 -2 12 2 10 4`,
          stroke: "ink",
          width: 2,
        },
        { d: rect(-5, 0.6, 10, 3.6, 1.2), fill: "ink", edge: true },
        { d: rect(-11, 3, 22, 13.5, 3), fill: "ink", edge: true },
        { d: circle(0, 9.8, 4.6), fill: "metal" },
        { d: circle(0, 9.8, 2.8), fill: "ink" },
        { d: circle(1.1, 8.7, 0.9), fill: "paper", opacity: 0.8 },
        { d: rect(6, 5, 3, 2, 0.6), fill: "paper", opacity: 0.7 },
      ]);
  }
}
