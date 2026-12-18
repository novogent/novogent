import { fnv1a } from "@novogent/tokens";

/** Body shapes, in the order the editor offers them. */
export const AVATAR_BODIES = [
  "round",
  "squircle",
  "bean",
  "egg",
  "drop",
  "bell",
  "ghost",
  "cloud",
  "mound",
  "capsule",
  "dome",
  "hex",
] as const;
export type AvatarBody = (typeof AVATAR_BODIES)[number];

/** Eye styles; the first six are the calm ones a Bot gets when nobody chose. */
export const AVATAR_EYES = [
  "pill",
  "dot",
  "round",
  "bean",
  "square",
  "line",
  "focused",
  "sleepy",
  "smile",
  "heart",
] as const;
export type AvatarEyes = (typeof AVATAR_EYES)[number];

/** What a Bot wears on its head: a hat of its trade, a headset, or something growing there. */
export const AVATAR_HEADWEAR = [
  "chef-hat",
  "hard-hat",
  "grad-cap",
  "beret",
  "beanie",
  "cap",
  "captain-hat",
  "top-hat",
  "crown",
  "wizard-hat",
  "party-hat",
  "headset",
  "headphones",
  "headband",
  "pencil",
  "bow",
  "sprout",
  "antenna",
] as const;
export type AvatarHeadwear = (typeof AVATAR_HEADWEAR)[number];

/** What a Bot wears over its eyes or on its cheeks. */
export const AVATAR_FACEWEAR = [
  "glasses",
  "square-glasses",
  "monocle",
  "goggles",
  "blush",
] as const;
export type AvatarFacewear = (typeof AVATAR_FACEWEAR)[number];

/** What a Bot wears at its neck or on its chest. */
export const AVATAR_NECKWEAR = [
  "bow-tie",
  "tie",
  "scarf",
  "stethoscope",
  "badge",
  "whistle",
  "camera",
] as const;
export type AvatarNeckwear = (typeof AVATAR_NECKWEAR)[number];

/** The parts an avatar is drawn from; each wear slot may be empty. */
export interface AvatarParts {
  body: AvatarBody;
  eyes: AvatarEyes;
  head: AvatarHeadwear | null;
  face: AvatarFacewear | null;
  neck: AvatarNeckwear | null;
}

/** A Bot's whole look: its parts and its own colour, or null to wear its hue. */
export interface AvatarLook extends AvatarParts {
  /** `#rrggbb`; null draws the body in the Bot's hue. */
  color: string | null;
}

/** The look slots in the order the editor shows them. */
export const AVATAR_SLOTS = ["body", "eyes", "head", "face", "neck"] as const;
export type AvatarSlot = (typeof AVATAR_SLOTS)[number];

/** The options of each slot; the wear slots also take none. */
export const AVATAR_OPTIONS = {
  body: AVATAR_BODIES,
  eyes: AVATAR_EYES,
  head: AVATAR_HEADWEAR,
  face: AVATAR_FACEWEAR,
  neck: AVATAR_NECKWEAR,
} as const;

const CALM_EYES = 6;

/**
 * The look of a Bot nobody chose one for: a body and calm eyes its id picks, nothing worn, in its
 * hue. Novogent saves it when it makes a Bot, so a longer part list later does not change it.
 */
export function defaultAvatar(botId: string): AvatarLook {
  return {
    body: AVATAR_BODIES[fnv1a(`body:${botId}`) % AVATAR_BODIES.length] ?? "round",
    eyes: AVATAR_EYES[fnv1a(`eyes:${botId}`) % CALM_EYES] ?? "pill",
    head: null,
    face: null,
    neck: null,
    color: null,
  };
}

const isOneOf = <T extends string>(options: readonly T[], value: string | null): value is T =>
  value !== null && (options as readonly string[]).includes(value);

/** The look with `slot` set to `option`; an option the slot does not have leaves it unchanged. */
export function withPart(look: AvatarLook, slot: AvatarSlot, option: string | null): AvatarLook {
  switch (slot) {
    case "body":
      return isOneOf(AVATAR_BODIES, option) ? { ...look, body: option } : look;
    case "eyes":
      return isOneOf(AVATAR_EYES, option) ? { ...look, eyes: option } : look;
    case "head":
      return option === null || isOneOf(AVATAR_HEADWEAR, option) ? { ...look, head: option } : look;
    case "face":
      return option === null || isOneOf(AVATAR_FACEWEAR, option) ? { ...look, face: option } : look;
    case "neck":
      return option === null || isOneOf(AVATAR_NECKWEAR, option) ? { ...look, neck: option } : look;
  }
}

/** True when both looks draw the same avatar. */
export function sameLook(a: AvatarLook | null, b: AvatarLook | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.body === b.body &&
    a.eyes === b.eyes &&
    a.head === b.head &&
    a.face === b.face &&
    a.neck === b.neck &&
    a.color === b.color
  );
}

/** A look drawn at random, for the editor's shuffle; `random` returns numbers in [0, 1). */
export function randomLook(random: () => number, color: string | null): AvatarLook {
  const one = <T>(options: readonly [T, ...T[]]): T =>
    options[Math.floor(random() * options.length)] ?? options[0];
  const maybe = <T>(options: readonly [T, ...T[]], chance: number): T | null =>
    random() < chance ? one(options) : null;
  return {
    body: one(AVATAR_BODIES),
    eyes: one(AVATAR_EYES),
    head: maybe(AVATAR_HEADWEAR, 0.75),
    face: maybe(AVATAR_FACEWEAR, 0.35),
    neck: maybe(AVATAR_NECKWEAR, 0.4),
    color,
  };
}
