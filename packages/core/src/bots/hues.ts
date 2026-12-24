import { BOT_HUES, DEFAULT_BOT_HUE } from "@novogent/tokens";

/** A colour of the palette that none of these Bots wears yet. */
export function freeHue(bots: Iterable<{ hue: number | null }>): number {
  const worn = new Set([...bots].map(({ hue }) => hue));
  return BOT_HUES.find((hue) => !worn.has(hue)) ?? DEFAULT_BOT_HUE;
}

/**
 * Names for the Bot hues of the palette in `packages/tokens` (BOT_HUES), so the colour picker can say
 * which colour a swatch is. A hue between two palette hues takes the nearer one's name.
 */
const HUE_NAMES = [
  [265, "indigo"],
  [240, "blue"],
  [215, "sky"],
  [190, "teal"],
  [165, "mint"],
  [140, "green"],
  [95, "yellow"],
  [65, "orange"],
  [40, "coral"],
  [15, "red"],
  [345, "pink"],
  [300, "purple"],
] as const;

export type HueName = (typeof HUE_NAMES)[number][1];

const distance = (a: number, b: number) => {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return Math.min(d, 360 - d);
};

/** The colour word for a hue angle (its translation is `botEditor.colours.<name>`). */
export function hueName(hue: number): HueName {
  let best: (typeof HUE_NAMES)[number] = HUE_NAMES[0];
  for (const entry of HUE_NAMES) if (distance(entry[0], hue) < distance(best[0], hue)) best = entry;
  return best[1];
}
