import {
  PALETTE_RECENT_KEY,
  addPaletteRecent,
  isApplePlatform,
  readPaletteRecents,
} from "@novogent/core";
import { useSyncExternalStore } from "react";

// Which of the palette's two layers is up, shared by the frame's shortcut listener, the triggers
// and the layers themselves. At most one is open: opening one closes the other.

type Layer = "palette" | "shortcuts" | null;

let layer: Layer = null;
const listeners = new Set<() => void>();

function setLayer(next: Layer): void {
  if (next === layer) return;
  layer = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const openPalette = () => setLayer("palette");
export const openShortcuts = () => setLayer("shortcuts");
export const closeLayer = () => setLayer(null);
export const openLayer = (): Layer => layer;

export function useLayer(): Layer {
  return useSyncExternalStore(subscribe, () => layer);
}

function platformName(): string {
  if (typeof navigator === "undefined") return "";
  // Client hints where the browser has them; `navigator.platform` everywhere else.
  const hints: unknown = Reflect.get(navigator, "userAgentData");
  const platform: unknown =
    hints && typeof hints === "object" ? Reflect.get(hints, "platform") : null;
  return typeof platform === "string" && platform
    ? platform
    : navigator.platform || navigator.userAgent;
}

/** Apple devices show ⌘ and listen for it; every other device uses Ctrl. */
export const applePlatform = isApplePlatform(platformName());

const FINE = "(hover: hover) and (pointer: fine)";

/** A mouse or trackpad with hover: keyboard hints and the shortcut help are shown. */
export const finePointer = () => window.matchMedia(FINE).matches;

export function useFinePointer(): boolean {
  return useSyncExternalStore((onChange) => {
    const query = window.matchMedia(FINE);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, finePointer);
}

/** What this browser opened from the palette lately, newest first; empty where storage refuses. */
export function storedRecents(): string[] {
  try {
    return readPaletteRecents(window.localStorage.getItem(PALETTE_RECENT_KEY));
  } catch {
    return [];
  }
}

export function rememberRecent(id: string): void {
  try {
    const next = addPaletteRecent(storedRecents(), id);
    window.localStorage.setItem(PALETTE_RECENT_KEY, JSON.stringify(next));
  } catch {
    // Not kept: the palette simply shows no recent entries next time.
  }
}
