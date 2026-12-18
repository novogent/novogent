/**
 * The desktop app's title bar (apps/desktop). Its window draws no system title bar: the system's
 * own window buttons sit over the page (the Window Controls Overlay) and the page draws the rest
 * of the row, keeps it clear of them and lets it move the window. In a browser there is no
 * overlay and nothing here changes the page.
 *
 * `data-titlebar` on html says who draws the row: the wide frame's top row (`frame`), which
 * claims it while it shows, or the strip over every other page (`strip`). index.css turns that
 * into the `--ng-titlebar-*` lengths the layout uses.
 */
import { useLayoutEffect, useSyncExternalStore } from "react";

/** The overlay as Chromium exposes it; TypeScript's DOM types do not carry it yet. */
interface WindowControlsOverlay extends EventTarget {
  readonly visible: boolean;
  getTitlebarAreaRect(): DOMRect;
}

export interface TitleBar {
  /** The window's buttons sit over the page: the page draws the title bar. */
  readonly overlay: boolean;
  /** Some of the buttons sit at the row's start (a Mac, or a Linux button layout that says so). */
  readonly leading: boolean;
  /** The wide frame's top row is the title bar, so no strip shows. */
  readonly framed: boolean;
}

const overlay: WindowControlsOverlay | undefined =
  typeof navigator === "undefined"
    ? undefined
    : (navigator as Navigator & { windowControlsOverlay?: WindowControlsOverlay })
        .windowControlsOverlay;

const listeners = new Set<() => void>();
let claims = 0;
const states = new Map<string, TitleBar>();
let current = read();

function read(): TitleBar {
  const shown = overlay?.visible === true;
  const bar = {
    overlay: shown,
    leading: shown && (overlay?.getTitlebarAreaRect().x ?? 0) > 0,
    framed: shown && claims > 0,
  };
  // One object per combination, so an unchanged bar never renders anything again.
  const key = `${bar.overlay}${bar.leading}${bar.framed}`;
  const known = states.get(key);
  if (known) return known;
  states.set(key, bar);
  return bar;
}

function update(): void {
  const next = read();
  const root = document.documentElement;
  if (!next.overlay) delete root.dataset.titlebar;
  else root.dataset.titlebar = next.framed ? "frame" : "strip";
  if (next === current) return;
  current = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) overlay?.addEventListener("geometrychange", update);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) overlay?.removeEventListener("geometrychange", update);
  };
}

const snapshot = () => current;
const NONE: TitleBar = { overlay: false, leading: false, framed: false };

/** Where the window's buttons are and who draws the title bar; nothing in a browser. */
export function useTitleBar(): TitleBar {
  return useSyncExternalStore(subscribe, snapshot, () => NONE);
}

/**
 * Makes the wide frame's top row the title bar while `active`; the strip shows otherwise. Runs
 * before paint, so crossing 900 px never shows both or neither.
 */
export function useFrameTitleBar(active: boolean): void {
  useLayoutEffect(() => {
    if (!active || !overlay) return;
    claims += 1;
    update();
    return () => {
      claims -= 1;
      update();
    };
  }, [active]);
}

// The first paint already leaves room for the buttons, before React mounts.
if (overlay) update();
