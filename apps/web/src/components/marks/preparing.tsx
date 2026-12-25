import { useTranslation } from "@novogent/i18n";
import { Spinner } from "@novogent/ui/components/spinner";
import { useEffect, useRef } from "react";

/**
 * Over a message box whose message is getting its comments ready: says so while the box takes no
 * input, and gives the cursor back once it does.
 */
export function PreparingMarks({ on, focus }: { on: boolean; focus: () => void }) {
  const { t } = useTranslation();
  const back = useRef(focus);
  useEffect(() => {
    back.current = focus;
  }, [focus]);
  useEffect(() => {
    if (!on) return;
    return () => {
      const lost = !document.activeElement || document.activeElement === document.body;
      // A phone would open its keyboard, which the press on Send closed.
      if (lost && !window.matchMedia("(pointer: coarse)").matches)
        requestAnimationFrame(() => back.current());
    };
  }, [on]);
  return (
    <p
      role="status"
      className="pointer-events-none absolute inset-x-0 bottom-full z-1 mb-2 flex justify-center text-footnote"
    >
      {on ? (
        <span className="flex animate-pop items-center gap-2 rounded-full bg-elevated px-3.5 py-2 text-ink-2 shadow-float">
          <Spinner className="size-3.5" />
          {t("files.marks.preparing")}
        </span>
      ) : null}
    </p>
  );
}
