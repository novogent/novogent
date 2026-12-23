import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { TextQuote } from "lucide-react";
import { useCallback, useEffect, useState, type RefObject } from "react";
import { createPortal } from "react-dom";

/** Room between the selected words and the button, and between the button and the thread's edge. */
const GAP_PX = 8;
/** Half the button's usual width, which keeps it inside the thread. */
const HALF_PX = 56;
/** The button's height, for the choice of above or below. */
const HEIGHT_PX = 44;

interface Picked {
  text: string;
  x: number;
  y: number;
}

const holder = (node: Node | null): Element | null =>
  node instanceof Element ? node : (node?.parentElement ?? null);

/** The words a person selected inside one reply of `root`, and where to offer the quote. */
function pickedIn(root: HTMLElement): Picked | null {
  const selection = document.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  const card = holder(range.startContainer)?.closest("[data-reply-card]");
  if (!card || !root.contains(card)) return null;
  // A triple click ends the range at the start of what follows the paragraph, with none of it.
  if (!card.contains(range.endContainer) && range.endOffset !== 0) return null;
  const text = selection.toString().trim();
  if (!text) return null;
  const words = range.getBoundingClientRect();
  const frame = root.getBoundingClientRect();
  if (words.bottom < frame.top || words.top > frame.bottom) return null;
  // A finger's own selection menu stands above the words, so the button goes below them.
  const above =
    !window.matchMedia("(pointer: coarse)").matches && words.top - HEIGHT_PX - GAP_PX > frame.top;
  const below = Math.min(words.bottom + GAP_PX, frame.bottom - HEIGHT_PX - GAP_PX);
  return {
    text,
    x: Math.min(
      Math.max(words.left + words.width / 2, frame.left + HALF_PX),
      frame.right - HALF_PX,
    ),
    y: above ? words.top - HEIGHT_PX : below,
  };
}

/**
 * Offers to quote the words a person selected in a Bot's reply: a button beside the selection puts
 * them at the top of the message box. The reply's own Quote action takes the whole reply.
 */
export function SelectionQuote({
  thread,
  onQuote,
}: {
  thread: RefObject<HTMLElement | null>;
  onQuote: (text: string) => void;
}) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<Picked | null>(null);
  const read = useCallback(
    () => setPicked(thread.current ? pickedIn(thread.current) : null),
    [thread],
  );

  useEffect(() => {
    let pressed = false;
    // While the pointer still drags, the button would run after it.
    const onDown = () => void (pressed = true);
    const onUp = () => {
      pressed = false;
      // The browser settles the selection after the event that ended it.
      requestAnimationFrame(read);
    };
    const onChange = () => {
      if (!pressed || document.getSelection()?.isCollapsed) read();
    };
    const root = thread.current;
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointerup", onUp, true);
    document.addEventListener("pointercancel", onUp, true);
    document.addEventListener("selectionchange", onChange);
    root?.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointerup", onUp, true);
      document.removeEventListener("pointercancel", onUp, true);
      document.removeEventListener("selectionchange", onChange);
      root?.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, [thread, read]);

  if (!picked) return null;
  return createPortal(
    <div
      // The button's own fill is see-through, and it stands over the thread's text.
      className="fixed z-40 -translate-x-1/2 animate-fade rounded-full bg-elevated shadow-float"
      style={{ left: picked.x, top: picked.y }}
    >
      <Button
        size="sm"
        data-action="quote-selection"
        icon={<TextQuote aria-hidden />}
        // A press would drop the selection before the click reads it.
        onPointerDown={(event) => event.preventDefault()}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          onQuote(picked.text);
          document.getSelection()?.removeAllRanges();
          setPicked(null);
        }}
      >
        {t("chat.actions.quote")}
      </Button>
    </div>,
    document.body,
  );
}
