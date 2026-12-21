import { openingLine, readableLine } from "@novogent/core";
import { cn } from "@novogent/ui/lib/utils";
import { useLayoutEffect, useMemo, useRef } from "react";

import { Markdown } from "./markdown";
import { PreviewProvider, usePreviewChat } from "./preview-card";

/**
 * The top of a routine's result as the Bot wrote it, its views, pages and widgets drawn, inside a
 * card that opens the whole of it: a result that fits shows whole and its links work; a longer one
 * fades out at the card's height and is `inert`, with its opening words left for a screen reader.
 */
export function ResultPeek({
  text,
  at,
  cut,
  onCut,
  short = false,
}: {
  text: string;
  /** When the result was written, so its views draw as they stood then. */
  at: number | null;
  /** Whether the result runs past the card, as `onCut` last said. */
  cut: boolean;
  onCut: (cut: boolean) => void;
  /** Less of it, where the Bot's review follows. */
  short?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const chat = usePreviewChat();
  // An inert page's own look at its texts finds nothing under them, so the Bot would hear of faults
  // the page does not have.
  const quiet = useMemo(() => chat && { ...chat, reports: false }, [chat]);

  useLayoutEffect(() => {
    const el = box.current;
    const content = el?.firstElementChild;
    if (!el || !content) return;
    const measure = () => onCut(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(content);
    return () => observer.disconnect();
  }, [onCut, text]);

  return (
    <>
      {cut ? <p className="sr-only">{openingLine(text) || readableLine(text)}</p> : null}
      <div
        ref={box}
        inert={cut}
        data-result-peek={cut ? "cut" : "whole"}
        className={cn(
          "min-w-0 overflow-hidden",
          short ? "max-h-28" : "max-h-52",
          cut
            ? "mask-b-from-60%"
            : // The card's press lies over the words; what a result links to stays above it.
              "pointer-events-none relative z-1 [&_:is(a,button,summary,iframe)]:pointer-events-auto",
        )}
      >
        <PreviewProvider value={quiet}>
          <Markdown text={text} at={at} />
        </PreviewProvider>
      </div>
    </>
  );
}
