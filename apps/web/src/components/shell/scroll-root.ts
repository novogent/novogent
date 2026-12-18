import { createContext, useContext } from "react";

/**
 * The element a page scrolls in: the wide frame's content card, or null where the window scrolls
 * (phones). Pages that follow their scroll position read it here instead of assuming the window.
 */
export const ScrollRoot = createContext<HTMLElement | null>(null);

export function useScrollRoot(): HTMLElement | null {
  return useContext(ScrollRoot);
}

/** How far the page has scrolled. */
export function scrolledBy(root: HTMLElement | null): number {
  return root ? root.scrollTop : window.scrollY;
}

/** Calls `listener` on every scroll of the page; returns the way to stop. */
export function followScroll(root: HTMLElement | null, listener: () => void): () => void {
  const target: HTMLElement | Window = root ?? window;
  target.addEventListener("scroll", listener, { passive: true });
  return () => target.removeEventListener("scroll", listener);
}

/** Where the page's visible area starts on screen, for comparing an element's box against it. */
export function viewTop(root: HTMLElement | null): number {
  return root ? root.getBoundingClientRect().top : 0;
}
