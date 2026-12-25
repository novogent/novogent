import { entryOfRow, type TimelineEntry } from "@novogent/core";
import { useRowTarget } from "@novogent/core/queries";
import { useCallback, useEffect, useRef, type RefObject } from "react";

/** Entries drawn above a message brought into view, so it reads with what led to it. */
const CONTEXT = 4;

/** Shows a stored message of the chat, at the heading of a reply when one is named. */
export type ShowMessage = (rowId: number, heading?: string) => void;

const plain = (text: string | null) => (text ?? "").replace(/\s+/g, " ").trim();

/**
 * Brings a stored message of the chat into view: reads older pages until it is loaded, widens the
 * drawn window to it, then centres it and gives it focus. `drawn` and `from` are the thread's
 * entries and the first one drawn; `widenTo` starts the window at an entry.
 */
export function useShowRow({
  scroller,
  drawn,
  from,
  widenTo,
  loadTo,
}: {
  scroller: RefObject<HTMLDivElement | null>;
  drawn: TimelineEntry[];
  from: number;
  widenTo: (entryId: string) => void;
  loadTo: (rowId: number) => Promise<boolean>;
}): ShowMessage {
  const { target, show, reached } = useRowTarget(loadTo);
  const part = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (target === null) return;
    // Absent while older pages are read, or until the deferred entries catch up with them.
    const index = entryOfRow(drawn, target);
    const entry = drawn[index];
    if (!entry) return;
    if (index < from) {
      widenTo(drawn[Math.max(0, index - CONTEXT)]?.id ?? entry.id);
      return;
    }
    reached();
    // Two frames: a drawer that was open closes and hands focus back first, then the message takes it.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const drawnEntry = scroller.current?.querySelector<HTMLElement>(
          `[data-entry="${CSS.escape(entry.id)}"]`,
        );
        const heading = part.current;
        const row =
          (heading &&
            [...(drawnEntry?.querySelectorAll<HTMLElement>('[role="heading"]') ?? [])].find(
              ({ textContent }) => plain(textContent) === plain(heading),
            )) ||
          drawnEntry;
        if (!row) return;
        row.tabIndex = -1;
        // At once: a glide misses the message when the ones it passes measure on the way.
        row.scrollIntoView({ block: row === drawnEntry ? "center" : "start", behavior: "instant" });
        row.focus({ preventScroll: true });
        row.removeAttribute("data-shown");
        void row.offsetWidth;
        row.setAttribute("data-shown", "");
        row.addEventListener("animationend", () => row.removeAttribute("data-shown"), {
          once: true,
        });
      }),
    );
  }, [target, reached, drawn, from, widenTo, scroller]);

  return useCallback(
    (rowId, heading) => {
      part.current = heading;
      show(rowId);
    },
    [show],
  );
}
