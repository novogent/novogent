// What a page drawn in a closed frame (ADR-025) takes from the place it sits in. The theme is read at
// the frame's own place, since a panel or a plate resolves the tokens its own way.
import type { FrameTheme } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { FRAME_COLORS, type FrameColor } from "@novogent/tokens/page";
import { useEffect, useState, type RefObject } from "react";

import { useTheme } from "@/components/theme-provider";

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

/** The app's own light or dark theme, whichever of them the person has chosen. */
export function schemeTheme(scheme: FrameTheme["scheme"]): FrameTheme {
  const place = document.createElement("div");
  place.className = scheme === "dark" ? "scheme-dark" : "scheme-light";
  document.body.append(place);
  const colors = colorsAt(place);
  place.remove();
  return { scheme, colors };
}

/** The theme the element under `box` shows, the same object until it changes; null until it is read. */
export function useFrameTheme(box: RefObject<HTMLElement | null>): FrameTheme | null {
  const { resolvedTheme } = useTheme();
  const [theme, setTheme] = useState<FrameTheme | null>(null);
  useEffect(() => {
    if (box.current)
      setTheme({
        scheme: resolvedTheme === "dark" ? "dark" : "light",
        colors: colorsAt(box.current),
      });
  }, [box, resolvedTheme]);
  return theme;
}

/** The language a page formats the person's numbers and dates in. */
export function useFrameLocale(): string {
  const { i18n } = useTranslation();
  return i18n.resolvedLanguage ?? i18n.language;
}
