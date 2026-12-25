import { useEffect, useRef, type RefObject } from "react";

/** How many earlier pages are read to find a message that is not on the newest one. */
const PAGES = 8;

/** Brings the message `at` into the middle of the conversation once, reading back to it if needed. */
export function usePointedMessage({
  scroller,
  at,
  loaded,
  entries,
  more,
  loading,
  onEarlier,
}: {
  scroller: RefObject<HTMLElement | null>;
  at: string | undefined;
  loaded: boolean;
  /** What is drawn; it changes as pages arrive. */
  entries: unknown;
  more: boolean;
  loading: boolean;
  onEarlier: () => void;
}): void {
  const search = useRef<{ at: string; pages: number; done: boolean } | null>(null);
  useEffect(() => {
    if (!at || !loaded || loading) return;
    if (search.current?.at !== at) search.current = { at, pages: 0, done: false };
    const mine = search.current;
    if (mine.done) return;
    const found = scroller.current?.querySelector(`[data-entry="${CSS.escape(at)}"]`);
    if (found) {
      mine.done = true;
      found.scrollIntoView({ block: "center" });
    } else if (more && mine.pages < PAGES) {
      mine.pages += 1;
      onEarlier();
    } else mine.done = true;
  }, [scroller, at, loaded, entries, more, loading, onEarlier]);
}
