import { useMatches } from "@tanstack/react-router";

/**
 * The path of the page on screen, without a trailing slash. The frame's layout reads it rather than
 * the location, which moves to the next page while that page's code still loads: a frame laid out
 * for a page not yet drawn hides or swaps its parts around the old page for that wait.
 */
export function useShownPath(): string {
  return useMatches({
    select: (matches) => matches.at(-1)?.pathname.replace(/\/+$/, "") || "/",
  });
}
