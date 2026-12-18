import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";

/** How close to the end, in pixels, a reader scrolling down has to come to be followed again. */
const NEAR_END = 80;

/**
 * Keeps a conversation at its newest line while the reader is there, and offers the way back
 * (`atEnd` false) once they scroll up. Only the reader moving up stops the following, from the first
 * pixel: content that grows after a render (a picture that loads, a card that opens) or under a
 * scroll to the end keeps it. The follower moves the position only when the content or the view
 * changes size, so it never pulls against the reader's own scroll. The scroller's first child is
 * its content.
 */
export function useFollowEnd(scroller: RefObject<HTMLElement | null>) {
  const following = useRef(true);
  const lastTop = useRef(0);
  /** The content and view heights the position last answered to. */
  const seen = useRef({ content: -1, view: -1 });
  const [atEnd, setAtEnd] = useState(true);
  const [scrolled, setScrolled] = useState(false);

  const toEnd = useCallback(
    (smooth = false) => {
      const el = scroller.current;
      if (!el) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollTo({ top: el.scrollHeight, behavior: smooth && !reduce ? "smooth" : "auto" });
      // Content that shrank (a picture swapping its placeholder) pulls the position up; its scroll
      // event can arrive after the content grew back, so where this scroll landed is the baseline.
      lastTop.current = el.scrollTop;
      seen.current = { content: el.scrollHeight, view: el.clientHeight };
    },
    [scroller],
  );

  /** Moves to the end while following, once the content or the view has changed size. */
  const keep = useCallback(() => {
    const el = scroller.current;
    if (!el || !following.current) return;
    if (el.scrollHeight === seen.current.content && el.clientHeight === seen.current.view) return;
    toEnd();
  }, [scroller, toEnd]);

  const onScroll = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const fromEnd = el.scrollHeight - el.scrollTop - el.clientHeight;
    const end = fromEnd < NEAR_END;
    // A small step up counts too: a trackpad or a smooth wheel moves a few pixels per event, and a
    // reply growing between them would pull the reader back each time. Content that shrank moves
    // the position up as well, but leaves it at the end.
    const movedUp = el.scrollTop < lastTop.current - 1 && fromEnd > 1;
    lastTop.current = el.scrollTop;
    const next = !movedUp && (following.current || end);
    // A reader scrolling back near the end is followed from where they are; a jump to the end here
    // would stop a touch fling short of it and shake the chat as it lands.
    if (next && !following.current)
      seen.current = { content: el.scrollHeight, view: el.clientHeight };
    following.current = next;
    setAtEnd(next);
    setScrolled(el.scrollTop > 4);
    // A scroll to the end that landed short because the content grew meanwhile goes on.
    if (next && !end) toEnd();
  }, [scroller, toEnd]);

  const stick = useCallback(() => {
    following.current = true;
  }, []);

  useLayoutEffect(() => keep());

  // The view resizes without a render too: a phone's keyboard opening, a window made smaller.
  useEffect(() => {
    const el = scroller.current;
    const content = el?.firstElementChild;
    if (!el || !content || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(keep);
    watch.observe(content);
    watch.observe(el);
    return () => watch.disconnect();
  }, [scroller, keep]);

  /** `stick` follows the end again, as when the person sends a message. */
  return useMemo(
    () => ({ atEnd, scrolled, toEnd, onScroll, stick }),
    [atEnd, scrolled, toEnd, onScroll, stick],
  );
}
