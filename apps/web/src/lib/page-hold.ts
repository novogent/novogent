import { useRouterState } from "@tanstack/react-router";
import { useEffect, useSyncExternalStore } from "react";

/*
 * What this page would lose if it closed: a call, a recording, an upload, files waiting to be
 * sent, words typed into a form. The desktop app closes the page of a hidden window to free its
 * memory, and leaves one that holds something open (`lib/desktop.ts`).
 */

const holds = new Set<symbol>();
let typed = false;
const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of listeners) listener();
};

/** Holds the page until the returned function is called. */
export function holdPage(): () => void {
  const hold = Symbol("page-hold");
  holds.add(hold);
  tell();
  return () => {
    if (holds.delete(hold)) tell();
  };
}

/** Holds the page while `active`. */
export function usePageHold(active: boolean): void {
  useEffect(() => (active ? holdPage() : undefined), [active]);
}

// The composer keeps its own draft on this device, and a search is no loss.
const KEPT = "[data-draft-kept], [type=search], [role=searchbox], [role=combobox], [type=range]";

function onInput(event: Event): void {
  if (typed || !(event.target instanceof Element) || event.target.matches(KEPT)) return;
  typed = true;
  // A render inside this event would come before React's own handler and put a controlled field
  // back to its old value, losing the first thing typed.
  setTimeout(tell);
}

if (typeof document !== "undefined")
  document.addEventListener("input", onInput, { capture: true, passive: true });

/** Whether the page holds something now. Typed words count until the person moves to another page. */
export function usePageHeld(): boolean {
  const path = useRouterState({ select: ({ location }) => location.pathname });
  useEffect(() => {
    if (!typed) return;
    typed = false;
    tell();
  }, [path]);
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => typed || holds.size > 0,
    () => false,
  );
}
