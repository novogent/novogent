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

/** The paints an avatar's parts are filled with; the drawing names them, these values colour them. */
export const AVATAR_PAINTS = [
  "body",
  "eye",
  "glint",
  "ink",
  "paper",
  "gold",
  "pop",
  "leaf",
  "metal",
  "blush",
] as const;
export type AvatarPaint = (typeof AVATAR_PAINTS)[number];

/** A light part needs an edge on a light page and a dark part on a dark one; mid tones need none. */
export type PaintTone = "light" | "mid" | "dark";

export interface AvatarPaints {
  fill: Record<AvatarPaint, string>;
  tone: Record<AvatarPaint, PaintTone>;
}

/** How yellow a hue is (0-1); yellows are lifted so they read gold instead of olive. */
const yellowness = (hue: number) => Math.max(0, Math.cos(((hue - 95) * Math.PI) / 180)) ** 4;

const toLab = ({ l, c, h }: Oklch) => {
  const rad = (h * Math.PI) / 180;
  return [l, c * Math.cos(rad), c * Math.sin(rad)] as const;
};
const apart = (x: Oklch, y: Oklch) => {
  const [l1, a1, b1] = toLab(x);
  const [l2, a2, b2] = toLab(y);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
};

function eachPaint<T>(value: (paint: AvatarPaint) => T): Record<AvatarPaint, T> {
  return {
    body: value("body"),
    eye: value("eye"),
    glint: value("glint"),
    ink: value("ink"),
    paper: value("paper"),
    gold: value("gold"),
    pop: value("pop"),
    leaf: value("leaf"),
    metal: value("metal"),
    blush: value("blush"),
  };
}

/** A Bot's body colour: the one chosen for it, else the middle tone of its hue. */
export function avatarBody(color: string | null, hue: number): Oklch {
  const chosen = color ? hexOklch(color) : null;
  return chosen ?? { l: 0.68 + 0.1 * yellowness(hue), c: 0.16, h: hue };
}

/**
 * A palette hue as the solid colour that stands for it: a Bot's face drawn without a colour of its
 * own, a swatch in a colour picker, a company's tile. The interface itself never takes it.
 */
export function hueHex(hue: number): string {
  const { l, c, h } = avatarBody(null, hue);
  return oklchHex(l, c, h);
}

/**
 * The paints of a Bot's avatar as hex, from its colour (or its hue when it has none) and its state.
 * Eyes turn light on a dark body, a part that would vanish into the body takes its second colour,
 * `error` mutes every paint and `offline` greys them.
 */
export function avatarPaints(
  color: string | null,
  hue: number,
  state: BotFaceState = "idle",
): AvatarPaints {
  const chosen = avatarBody(color, hue);
  const body =
    state === "offline"
      ? { l: 0.76, c: 0.02, h: chosen.h }
      : state === "error"
        ? { ...chosen, c: chosen.c * 0.5 }
        : chosen;
  // A grey body has no hue of its own; its parts take the Bot's.
  const h = chosen.c < 0.03 ? hue : chosen.h;
  const dark = body.l < 0.52;
  const unlike = (first: Oklch, second: Oklch) => (apart(body, first) < 0.12 ? second : first);
  const opposite = (h + 180) % 360;
  const paints: Record<AvatarPaint, Oklch> = {
    body,
    eye: dark ? { l: 0.97, c: 0.012, h } : { l: 0.23, c: Math.min(0.05, body.c * 0.35), h },
    glint: dark ? body : { l: 1, c: 0, h },
    ink: body.l < 0.4 ? { l: 0.93, c: 0.012, h } : { l: 0.25, c: 0.025, h },
    paper: body.l > 0.9 ? { l: 0.86, c: 0.012, h } : { l: 0.985, c: 0.005, h },
    gold: unlike({ l: 0.84, c: 0.15, h: 85 }, { l: 0.66, c: 0.17, h: 45 }),
    pop:
      chosen.c < 0.04
        ? { l: 0.63, c: 0.19, h: 25 }
        : { l: 0.63 + 0.14 * yellowness(opposite), c: 0.16, h: opposite },
    leaf: unlike({ l: 0.7, c: 0.17, h: 145 }, { l: 0.5, c: 0.13, h: 150 }),
    metal: unlike({ l: 0.8, c: 0.012, h: 260 }, { l: 0.55, c: 0.012, h: 260 }),
    blush: unlike({ l: 0.74, c: 0.12, h: 12 }, { l: 0.56, c: 0.17, h: 12 }),
  };
  const shown = (paint: AvatarPaint): Oklch => {
    const value = paints[paint];
    if (paint === "body" || state === "idle") return value;
    if (state === "offline") return { ...value, c: Math.min(value.c, 0.015) };
    return state === "error" ? { ...value, c: value.c * 0.5 } : value;
  };
  const fill = eachPaint((paint) => {
    const { l, c, h: angle } = shown(paint);
    return oklchHex(l, c, angle);
  });
  const tone = eachPaint((paint): PaintTone => {
    const { l } = paints[paint];
    return l >= 0.88 ? "light" : l <= 0.36 ? "dark" : "mid";
  });
  return { fill, tone };
}

export const BOT_STATES = [
  "idle",
  "listening",
  "thinking",
  "working",
  "waiting",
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
 * Novogent's mark, a Bot with an antenna, in a 64 by 64 box: the body and stem in the ink of the
 * ground it stands on, the ball in the highlight's lime. Paths use absolute M, L, C and Z only, so
 * the desktop shell and the icon scripts rasterize the same drawing; apps/web/public draws it too.
 */
export const NOVOGENT_MARK = {
  /** The body with its two eyes cut out; fill it even-odd. */
  body: "M10 38C10 26 19 20 32 20C45 20 54 26 54 38L54 43C54 54 45 60 32 60C19 60 10 54 10 43ZM24 33C25.657 33 27 34.343 27 36L27 40C27 41.657 25.657 43 24 43C22.343 43 21 41.657 21 40L21 36C21 34.343 22.343 33 24 33ZM40 33C41.657 33 43 34.343 43 36L43 40C43 41.657 41.657 43 40 43C38.343 43 37 41.657 37 40L37 36C37 34.343 38.343 33 40 33Z",
  /** The antenna's stem, from under the ball into the body. */
  stem: "M30.25 12L33.75 12L33.75 21L30.25 21Z",
  /** The antenna's ball. */
  ball: "M32 4C34.761 4 37 6.239 37 9C37 11.761 34.761 14 32 14C29.239 14 27 11.761 27 9C27 6.239 29.239 4 32 4Z",
  /** The highlight's lime (`--ng-highlight`): the ball on a dark ground, and the app icon's tile. */
  lime: { l: 0.913, c: 0.185, h: 118 },
  /** The lime darkened to 3:1 on white, so the ball reads on a light ground: `--ng-mark` there. */
  limeOnLight: { l: 0.64, c: 0.17, h: 126 },
  /** The highlight's ink (`--ng-highlight-ink`): the whole mark, ball included, on the lime tile. */
  tileInk: { l: 0.179, c: 0.006, h: 286 },
} as const satisfies Record<string, string | Oklch>;

/**
 * The app icon: the mark in `tileInk` on a rounded tile of `lime`, as fractions of the tile's side:
 * the corner radius, and the inset of the mark's 64 box from each edge.
 */
export const APP_ICON = { radius: 0.225, inset: 0.18 } as const;
