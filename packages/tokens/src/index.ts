/** Design tokens shared by every client. CSS lives in tokens.css; this file is for JS and React Native. */

/**
 * The type, shadow, corner and tracking steps tokens.css names beyond Tailwind's own, which class
 * merging has to know: unknown, `text-footnote` reads as a colour and `cn` drops it beside one.
 */
export const SCALE_STEPS = {
  text: ["caption", "footnote", "subhead", "body", "title", "headline", "large", "figure", "tab"],
  shadow: ["card", "field", "float", "sheet"],
  radius: ["face"],
  tracking: ["code"],
} as const;

/** The 12 Bot hues (OKLCH hue angles). The main Bot defaults to the first. */
export const BOT_HUES = [265, 240, 215, 190, 165, 140, 95, 65, 40, 15, 345, 300] as const;
export const DEFAULT_BOT_HUE = BOT_HUES[0];

/** FNV-1a 32-bit: a stable, fast hash so a Bot gets the same hue and look on every device. */
export function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** A Bot's hue: the stored one if any, else a deterministic pick from the palette. */
export function botHue(botId: string, stored?: number | null): number {
  if (typeof stored === "number" && Number.isFinite(stored)) return ((stored % 360) + 360) % 360;
  return BOT_HUES[fnv1a(botId) % BOT_HUES.length] ?? DEFAULT_BOT_HUE;
}

/** The hue for a Bot from the API: the main Bot defaults to the first palette hue. */
export function hueForBot(bot: { id: string; isDefault?: boolean; hue?: number | null }): number {
  return botHue(bot.id, bot.hue ?? (bot.isDefault ? DEFAULT_BOT_HUE : null));
}

/** Deterministic pseudo-random numbers in [0, 1) from a seed (mulberry32). */
export function seededRandom(seed: string): () => number {
  let a = fnv1a(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * An OKLCH colour as an sRGB hex. Outside sRGB the chroma drops until the colour fits, so it keeps
 * its hue instead of clipping toward another.
 */
export function oklchHex(lightness: number, chroma: number, hue: number): string {
  let fit = chroma;
  if (!inGamut(linearRgb(lightness, fit, hue))) {
    let low = 0;
    for (let step = 0; step < 24; step += 1) {
      const mid = (low + fit) / 2;
      if (inGamut(linearRgb(lightness, mid, hue))) low = mid;
      else fit = mid;
    }
    fit = low;
  }
  return `#${linearRgb(lightness, fit, hue)
    .map((c) => {
      const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
      return Math.round(Math.min(1, Math.max(0, v)) * 255)
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;
}

function linearRgb(lightness: number, chroma: number, hue: number): number[] {
  const h = (hue * Math.PI) / 180;
  const a = chroma * Math.cos(h);
  const b = chroma * Math.sin(h);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (rgb: number[]) => rgb.every((c) => c >= -1e-4 && c <= 1 + 1e-4);

/** A colour in OKLCH: lightness 0-1, chroma, hue angle. */
export interface Oklch {
  l: number;
  c: number;
  h: number;
}

/** The linear sRGB channels of a `#rgb` or `#rrggbb` colour; null for anything else. */
function linearChannels(color: string): [number, number, number] | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color);
  if (!match?.[1]) return null;
  const digits = match[1].length === 3 ? [...match[1]].map((d) => d + d).join("") : match[1];
  const channel = (i: number) => {
    const v = Number.parseInt(digits.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return [channel(0), channel(2), channel(4)];
}

/** A `#rgb` or `#rrggbb` colour in OKLCH; null for anything else. */
export function hexOklch(color: string): Oklch | null {
  const channels = linearChannels(color);
  if (!channels) return null;
  const [r, g, b] = channels;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    c: Math.hypot(a, bb),
    h: ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360,
  };
}

/** The OKLCH hue of a `#rgb` or `#rrggbb` colour; null for anything else or a grey. */
export function hexHue(color: string): number | null {
  const oklch = hexOklch(color);
  return oklch && oklch.c >= 0.02 ? Math.round(oklch.h) % 360 : null;
}

/**
 * A colour a person typed, as `#rgb`, `#rrggbb` (the `#` optional), `rgb(r, g, b)` or three numbers
 * up to 255, in the `#rrggbb` form the apps keep; null for anything else.
 */
export function readColor(text: string): string | null {
  const value = text.trim().toLowerCase();
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(value)?.[1];
  if (hex) return `#${hex.length === 3 ? [...hex].map((d) => d + d).join("") : hex}`;
  const rgb = /^(rgb\(\s*)?(\d{1,3})(?:\s*,\s*|\s+)(\d{1,3})(?:\s*,\s*|\s+)(\d{1,3})\s*(\))?$/.exec(
    value,
  );
  if (!rgb || Boolean(rgb[1]) !== Boolean(rgb[5])) return null;
  const channels = [rgb[2], rgb[3], rgb[4]].map(Number);
  if (channels.some((channel) => channel > 255)) return null;
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

// The relative luminance of the two inks in tokens.css: the light theme's and the dark theme's.
const DARK_INK = 0.0069;
const LIGHT_INK = 0.8975;

/**
 * The ink that reads on a surface of `color`, a `#rrggbb`: the one with the higher WCAG contrast, so
 * dark on a light colour and light on a dark one, whatever the theme.
 */
export function inkOn(color: string): "dark" | "light" {
  const [r, g, b] = linearChannels(color) ?? [1, 1, 1];
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (luminance + 0.05) / (DARK_INK + 0.05) >= (LIGHT_INK + 0.05) / (luminance + 0.05)
    ? "dark"
    : "light";
}

/** Every hue around a circle, for the swatch that opens a colour picker. */
export const HUE_WHEEL = `conic-gradient(${[0, 60, 120, 180, 240, 300, 360]
  .map((hue) => oklchHex(0.72, 0.15, hue))
  .join(", ")})`;

/** How yellow a hue is (0-1); yellows are lifted so they read gold instead of olive. */
const yellowness = (hue: number) => Math.max(0, Math.cos(((hue - 95) * Math.PI) / 180)) ** 4;

/**
 * A palette hue as the solid colour that stands for it: a Bot's face drawn without a colour of its
 * own, a swatch in a colour picker, a company's tile. The interface itself never takes it.
 */
export function hueHex(hue: number): string {
  return oklchHex(0.68 + 0.1 * yellowness(hue), 0.16, hue);
}

/** The moments of a Bot's day its face can show. */
export const BOT_STATES = [
  "idle",
  "typing",
  "listening",
  "thinking",
  "working",
  "waiting",
  "speaking",
  "done",
  "error",
  "offline",
] as const;
export type BotFaceState = (typeof BOT_STATES)[number];

/** Motion tokens in milliseconds and cubic-bezier control points (see .agents/skills/novogent/references/web-ui/motion.md). */
export const motion = {
  duration: { press: 90, fast: 160, base: 280, enter: 400, sheet: 300 },
  ease: {
    out: [0.2, 0.9, 0.25, 1],
    sheet: [0.3, 0.7, 0, 1],
    spring: [0.3, 1.35, 0.6, 1],
  },
} as const;

/**
 * Type scale in px, [size, line height], at both densities: `touch` under a finger, `compact` for
 * a mouse on a window at least 900 px wide (`--ng-text-*` in tokens.css).
 */
export const type = {
  touch: {
    caption: [12, 16],
    footnote: [13, 18],
    subhead: [15, 20],
    body: [16, 24],
    title: [18, 24],
    headline: [22, 28],
    large: [28, 34],
    figure: [40, 44],
  },
  compact: {
    caption: [11, 14],
    footnote: [12, 16],
    subhead: [13, 20],
    body: [14, 20],
    title: [15, 22],
    headline: [22, 28],
    large: [28, 34],
    figure: [40, 44],
  },
} as const;

/** Radii in px. A field is `lg`, a menu and a dialog `xl`, the composer `2xl`, a card and a sheet `3xl`. */
export const radius = {
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  "2xl": 20,
  "3xl": 24,
} as const;

/**
 * The colours of Novogent's mark: its body in the ink of the ground it stands on, its antenna's ball
 * in the highlight's lime. The drawing is a Bot's face, `MARK_PATHS` in packages/avatar.
 */
export const NOVOGENT_MARK = {
  /** The highlight's lime (`--ng-highlight`): the ball on a dark ground, and the app icon's tile. */
  lime: { l: 0.913, c: 0.185, h: 118 },
  /** The lime darkened to 3:1 on white, so the ball reads on a light ground: `--ng-mark` there. */
  limeOnLight: { l: 0.64, c: 0.17, h: 126 },
  /** The highlight's ink (`--ng-highlight-ink`): the whole mark, ball included, on the lime tile. */
  tileInk: { l: 0.179, c: 0.006, h: 286 },
} as const satisfies Record<string, Oklch>;

/**
 * The grounds a window shows where no stylesheet reaches: behind the system's own window buttons
 * and before a page paints. `tokens.css` paints the same ones.
 */
export const GROUNDS = {
  /** The wide frame (`--ng-frame`), one in both themes, and the dark ink (`--ng-ink`) on it. */
  frame: { l: 0.179, c: 0.006, h: 286 },
  frameInk: { l: 0.965, c: 0.003, h: 286 },
  /** A page's own ground (`--ng-bg`) in each theme. */
  light: { l: 0.951, c: 0.004, h: 301 },
  dark: { l: 0.155, c: 0.004, h: 286 },
} as const satisfies Record<string, Oklch>;

/**
 * The app icon: the mark in `tileInk` on a rounded tile of `lime`, as fractions of the tile's side:
 * the corner radius, and the inset of the mark's 64 box from each edge.
 */
export const APP_ICON = { radius: 0.225, inset: 0.18 } as const;
