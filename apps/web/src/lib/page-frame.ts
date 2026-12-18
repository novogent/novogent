// A page drawn in a frame that never gets this app's origin (ADR-025): a reply's live preview or
// view and a working-folder page or document on the Files page. Core builds the document; this
// reads the theme at the frame's place, since a panel or a plate resolves the tokens its own way.
import { FRAME_COLORS, frameHead, type FrameColor, type FrameTheme } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useEffect, useState, type RefObject } from "react";

import { useTheme } from "@/components/theme-provider";

/** Everything a Bot's page may do: run scripts, load from the web, submit, open links, save files. */
export const PAGE_SANDBOX =
  "allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals";

/** Each frame colour as the token it reads resolves inside `element`. */
function colorsAt(element: HTMLElement): Record<FrameColor, string> {
  const probe = document.createElement("span");
  element.append(probe);
  const colors = Object.fromEntries(
    Object.entries(FRAME_COLORS).map(([name, token]) => {
      probe.style.color = `var(${token})`;
      return [name, getComputedStyle(probe).color];
    }),
  ) as Record<FrameColor, string>;
  probe.remove();
  return colors;
}

/** The theme the element under `box` shows, or null until it is read. */
export function useFrameTheme(box: RefObject<HTMLElement | null>): FrameTheme | null {
  const { resolvedTheme } = useTheme();
  const [colors, setColors] = useState<Record<FrameColor, string> | null>(null);
  useEffect(() => {
    if (box.current) setColors(colorsAt(box.current));
  }, [box, resolvedTheme]);
  if (!colors) return null;
  return {
    scheme: resolvedTheme === "dark" ? "dark" : "light",
    colors,
    font: getComputedStyle(document.body).fontFamily,
  };
}

/** The frame's head for the theme under `box`, or null until it is read; `css` follows the theme. */
export function useThemeHead(box: RefObject<HTMLElement | null>, css = ""): string | null {
  const theme = useFrameTheme(box);
  return theme ? frameHead(theme, css) : null;
}

/** The language a page formats the person's numbers and dates in. */
export function useFrameLocale(): string {
  const { i18n } = useTranslation();
  return i18n.resolvedLanguage ?? i18n.language;
}
