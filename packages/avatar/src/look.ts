import { fnv1a, hexOklch, hueHex, oklchHex, type BotFaceState } from "@novogent/tokens";

import type { AvatarExpression, AvatarVoiceLook } from "./expressions.ts";

import { AVATAR_SHAPES, fittingTune, type AvatarShape, type ShapeTune } from "./shapes.ts";
import { AVATAR_SKINS } from "./skins.ts";

/** When a Bot that dozed off wakes: at any movement, at a touch, or only for work. */
export const AVATAR_WAKES = ["activity", "interaction", "manual"] as const;
export type AvatarWake = (typeof AVATAR_WAKES)[number];

/** The seconds without anything to do after which a Bot may doze off; 0 is never. */
export const AVATAR_NAPS = [0, 15, 60, 300] as const;
export type AvatarNap = (typeof AVATAR_NAPS)[number];

/** The antenna ball: its radius in the 240 box, and how long it keeps swinging (0 to 100). */
export const ANTENNA_SIZE = { min: 8, max: 28, step: 1 } as const;
export const ANTENNA_BOUNCE = { min: 0, max: 100, step: 5 } as const;

export interface AvatarAntenna {
  shown: boolean;
  size: number;
  bounce: number;
}

/** What the face does on its own and under a hand. */
export interface AvatarHabits {
  /** The eyes wander now and then while nothing happens. */
  lookAround: boolean;
  followPointer: boolean;
  /** Stroking its forehead makes it close its eyes. */
  petting: boolean;
  /** Pressing squeezes it. */
  squeeze: boolean;
  /** The antenna can be pulled. */
  tug: boolean;
  sleepAfter: AvatarNap;
  wakeOn: AvatarWake;
}

/** A Bot's whole look. */
export interface AvatarLook {
  shape: AvatarShape;
  tune: ShapeTune;
  /** A skin's id, or null for a head in one colour. */
  skin: string | null;
  /** The head's `#rrggbb`; null takes the Bot's hue. */
  color: string | null;
  /** The eyes' `#rrggbb`, "transparent" for see-through ones, or null for the skin's or readable ones. */
  eyeColor: string | null;
  /** Whether the lids cut the eyes with soft or with straight corners. */
  eyeStyle: "round" | "sharp";
  view: "2d" | "3d";
  antenna: AvatarAntenna;
  /** The colours that flow around the face in a call; null for none. */
  voiceLook: AvatarVoiceLook | null;
  /** The moments that play something other than their usual expression. */
  moments: Partial<Record<BotFaceState, AvatarExpression>>;
  habits: AvatarHabits;
}

export const PLAIN_ANTENNA: AvatarAntenna = { shown: true, size: 15, bounce: 50 };
export const PLAIN_HABITS: AvatarHabits = {
  lookAround: true,
  followPointer: true,
  petting: true,
  squeeze: true,
  tug: true,
  sleepAfter: 0,
  wakeOn: "activity",
};

/** A plain look in the given shape: what every part is until someone changes it. */
export const plainLook = (shape: AvatarShape = "original"): AvatarLook => ({
  shape,
  tune: {},
  skin: null,
  color: null,
  eyeColor: null,
  eyeStyle: "round",
  view: "2d",
  antenna: PLAIN_ANTENNA,
  voiceLook: "colorful",
  moments: {},
  habits: PLAIN_HABITS,
});

/**
 * The look of a Bot nobody chose one for: a shape its id picks, in its hue. Novogent saves it when
 * it makes a Bot, so a longer shape list later does not change it.
 */
export const defaultAvatar = (botId: string): AvatarLook =>
  plainLook(AVATAR_SHAPES[fnv1a(`shape:${botId}`) % AVATAR_SHAPES.length]);

const canonical = (value: unknown): unknown =>
  value && typeof value === "object"
    ? Object.entries(value)
        .filter(([, entry]) => entry !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([key, entry]) => [key, canonical(entry)])
    : value;

/** True when both looks draw and behave the same. */
export function sameLook(a: AvatarLook | null, b: AvatarLook | null): boolean {
  return a === b || JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}

/** The look in another shape, which starts from that shape's own settings. */
export const withShape = (look: AvatarLook, shape: AvatarShape): AvatarLook =>
  shape === look.shape ? look : { ...look, shape, tune: {} };

/** The look with some of its shape's settings changed. */
export const withSetting = (look: AvatarLook, change: ShapeTune): AvatarLook => ({
  ...look,
  tune: fittingTune(look.shape, { ...look.tune, ...change }),
});

/**
 * Another drawing for the same Bot: shape, skin and view at random. What it does, the colour chosen
 * for it and its voice colours stay. `random` returns numbers in [0, 1).
 */
export function randomLook(random: () => number, look: AvatarLook): AvatarLook {
  const one = <T>(options: readonly [T, ...T[]] | readonly T[], fallback: T): T =>
    options[Math.floor(random() * options.length)] ?? fallback;
  const shape = one(AVATAR_SHAPES, "original");
  const tune: ShapeTune =
    shape === "flower"
      ? { petals: one([4, 5, 6, 7, 8], 5) }
      : shape === "polygon"
        ? { sides: one([3, 4, 5, 6], 6) }
        : {};
  return {
    ...look,
    shape,
    tune: fittingTune(shape, tune),
    skin: random() < 0.75 ? one<string | null>(AVATAR_SKINS, null) : null,
    eyeColor: null,
    view: random() < 0.5 ? "3d" : "2d",
  };
}

/** A light head vanishes on a light page and a dark one on a dark page; a mid tone on neither. */
export type HeadTone = "light" | "mid" | "dark";

export function toneOf(color: string): HeadTone {
  const { l } = hexOklch(color) ?? { l: 0.6 };
  return l >= 0.88 ? "light" : l <= 0.36 ? "dark" : "mid";
}

/** How a head of one colour is painted. */
export interface HeadPaint {
  head: string;
  eyes: string;
}

/** The paint of a head in its own colour, or in the Bot's hue; its eyes stay readable on it. */
export function headPaint(color: string | null, hue: number): HeadPaint {
  const head = color ?? hueHex(hue);
  const { l, c, h } = hexOklch(head) ?? { l: 0.7, c: 0, h: hue };
  return {
    head,
    eyes: l < 0.75 ? "#ffffff" : oklchHex(0.23, Math.min(0.05, c * 0.35), h),
  };
}

/** The look as a renderer wears it, with the colours the hue decides filled in. */
export function wornLook(look: AvatarLook, hue: number): AvatarLook {
  if (look.skin) return look;
  const { head, eyes } = headPaint(look.color, hue);
  return { ...look, color: head, eyeColor: look.eyeColor ?? eyes };
}
