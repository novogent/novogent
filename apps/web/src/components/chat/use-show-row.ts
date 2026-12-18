import { entryOfRow, type TimelineEntry } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useCallback, useEffect, useState, type RefObject } from "react";
import { toast } from "sonner";

/** Entries drawn above a message brought into view, so it reads with what led to it. */
const CONTEXT = 4;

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
}) {
  const { t } = useTranslation();
  const [target, setTarget] = useState<number | null>(null);

  const show = useCallback(
    (rowId: number) => {
      setTarget(rowId);
      loadTo(rowId).then(
        (found) => {
          if (found) return;
          setTarget(null);
          toast(t("chat.pins.gone"));
        },
        () => {
          setTarget(null);
          toast.error(t("chat.cantOpen.body"));
        },
      );
    },
    [loadTo, t],
  );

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
    setTarget(null);
    // Two frames: a drawer that was open closes and hands focus back first, then the message takes it.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const row = scroller.current?.querySelector<HTMLElement>(
          `[data-entry="${CSS.escape(entry.id)}"]`,
        );
        if (!row) return;
        row.tabIndex = -1;
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        row.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
        row.focus({ preventScroll: true });
        row.removeAttribute("data-shown");
        void row.offsetWidth;
        row.setAttribute("data-shown", "");
        row.addEventListener("animationend", () => row.removeAttribute("data-shown"), {
          once: true,
        });
      }),
    );
  }, [target, drawn, from, widenTo, scroller]);

  return show;
}
