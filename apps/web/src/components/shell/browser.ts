import type { RosterStorage } from "@novogent/core";
import { useEffect, useState, useSyncExternalStore } from "react";

/** localStorage for the roster's marks; a browser that refuses it (private mode) keeps them in memory. */
export const browserStorage: RosterStorage = {
  getItem(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Refused: the marks last for this visit.
    }
  },
};

/** Whether the device says it has a network. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

/** Whether the tab is in front; a chat counts as read only while it is. */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState === "visible");
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
}

const WIDE = "(min-width: 900px)";
const TWO_PANES = "(min-width: 1280px)";
const TWO_PANES_BESIDE_ROSTER = "(min-width: 1536px)";

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
  );
}

/**
 * Whether the window is wide enough for the sidebar beside the pane. Only one of the two layouts is
 * rendered, so a page never holds a hidden copy of the roster.
 */
export function useWide(): boolean {
  return useMedia(WIDE);
}

/** Whether the pane beside the sidebar has room for two chats side by side. */
export function useTwoPanes(): boolean {
  return useMedia(TWO_PANES);
}

/** Whether a Bot's page, which has the roster beside it, has room for a list and what it opens. */
export function useTwoPanesBesideRoster(): boolean {
  return useMedia(TWO_PANES_BESIDE_ROSTER);
}

// Taller than any browser bar that slides away on scroll, shorter than a phone's keyboard.
const KEYBOARD_MIN_PX = 120;

/**
 * Whether an on-screen keyboard covers the bottom of the window: the visual viewport is then that
 * much shorter than the layout one. Its scale is multiplied back in, so a pinch zoom is not one.
 */
export function useKeyboardOpen(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const viewport = window.visualViewport;
      viewport?.addEventListener("resize", onChange);
      return () => viewport?.removeEventListener("resize", onChange);
    },
    () => {
      const viewport = window.visualViewport;
      if (!viewport) return false;
      return window.innerHeight - viewport.height * viewport.scale > KEYBOARD_MIN_PX;
    },
  );
}
