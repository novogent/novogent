// What a page a Bot wrote draws with (ADR-025): its colours and its fonts. The clients' frame reads
// both, and the server compiles the page's Tailwind classes against the same names.

/** The colours a page gets, by the names Hermes teaches Bots and the kit's own, each from a token. */
export const FRAME_COLORS = {
  "--background": "--ng-bg",
  "--foreground": "--ng-ink",
  "--muted-foreground": "--ng-ink-2",
  "--accent": "--ng-accent",
  "--accent-foreground": "--ng-accent-ink",
  "--border": "--ng-line-strong",
  "--card": "--ng-elevated",
  "--chart-1": "--ng-data-1",
  "--chart-2": "--ng-data-2",
  "--chart-3": "--ng-data-3",
  "--chart-4": "--ng-data-4",
  "--chart-5": "--ng-data-5",
  "--chart-6": "--ng-data-6",
  "--chart-7": "--ng-data-7",
  "--chart-8": "--ng-data-8",
  "--subtle": "--ng-ink-3",
  "--line": "--ng-line",
  "--fill": "--ng-fill-1",
  "--highlight": "--ng-highlight",
  "--highlight-foreground": "--ng-highlight-ink",
  "--success": "--ng-success",
  "--success-soft": "--ng-success-soft",
  "--warning": "--ng-warning",
  "--warning-soft": "--ng-warning-soft",
  "--danger": "--ng-danger",
  "--danger-soft": "--ng-danger-soft",
} as const;
export type FrameColor = keyof typeof FRAME_COLORS;

/**
 * The fonts a page may set text in, by the role its class names (`font-serif`) and by family. The
 * client's own origin serves each file, so a page never waits on, or tells, a font service.
 */
export const PAGE_FONTS = [
  { role: "sans", family: "Inter", weight: "100 900", fallback: "system-ui, sans-serif" },
  {
    role: "display",
    family: "Roundo",
    weight: "200 700",
    fallback: "Inter, system-ui, sans-serif",
  },
  { role: "mono", family: "Geist Mono", weight: "100 900", fallback: "ui-monospace, monospace" },
  {
    role: "grotesk",
    family: "Space Grotesk",
    weight: "300 700",
    fallback: "system-ui, sans-serif",
  },
  { role: "serif", family: "Fraunces", weight: "100 900", fallback: "Georgia, serif" },
  { role: "elegant", family: "Playfair Display", weight: "400 900", fallback: "Georgia, serif" },
  { role: "condensed", family: "Oswald", weight: "200 700", fallback: "Impact, sans-serif" },
  { role: "hand", family: "Caveat", weight: "400 700", fallback: "cursive" },
] as const;
export type PageFontFamily = (typeof PAGE_FONTS)[number]["family"];

/** A page font's CSS value: the family, then what draws the letters it lacks. */
export const fontStack = (font: (typeof PAGE_FONTS)[number]) =>
  `"${font.family}", ${font.fallback}`;

/**
 * The font families `page` sets text in, which its host sends it: Inter, and each one it names by
 * family or class. Code takes the mono font without naming it.
 */
export function pageFonts(page: string): PageFontFamily[] {
  return PAGE_FONTS.filter(
    ({ role, family }) =>
      family === PAGE_FONTS[0].family ||
      page.includes(family) ||
      new RegExp(`(?:\\b|--)font-${role}\\b`).test(page) ||
      (role === "mono" && /<(?:code|kbd|pre|samp)\b/i.test(page)),
  ).map(({ family }) => family);
}
