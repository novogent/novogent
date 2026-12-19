import { useTranslation } from "@novogent/i18n";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { ArrowDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { loadAgain } from "@/lib/app-update";

/** The disc moves half as far as the finger, so the pull resists as a native one does. */
const RESIST = 0.5;
/** The disc's travel at which letting go loads the page again. */
const ARMED_AT = 64;
const MAX_TRAVEL = 96;
/** The disc's size; it starts this far above the top edge, out of sight. */
const DISC = 40;
/** A finger moves this far before the pull decides whether it is one. */
const SLOP = 6;

/** Where a pull never starts: a dialog or menu over the page, a field, or a place that opts out. */
const NO_PULL =
  '[role="dialog"], [role="menu"], [role="listbox"], input, textarea, [contenteditable="true"], [data-no-pull]';

/** An app added to a phone's home screen has no browser bar and no pull of its own. */
const installedOnTouch = () =>
  (window.matchMedia("(display-mode: standalone)").matches ||
    Reflect.get(navigator, "standalone") === true) &&
  navigator.maxTouchPoints > 0;

/** Whether the page and every box around `target` that scrolls rest at their top. */
function atTop(target: EventTarget | null): boolean {
  if ((document.scrollingElement?.scrollTop ?? 0) > 0) return false;
  for (let box = target instanceof Element ? target : null; box; box = box.parentElement)
    if (box.scrollTop > 0) return false;
  return true;
}

type Pull = { travel: number; state: "idle" | "pulling" | "loading" };

/**
 * Pull to refresh for the app on a phone's home screen: a finger that starts at the top of the page
 * and pulls down brings a disc down with it; past its mark the arrow turns, and letting go loads the
 * page again with the newest version the server has. Anywhere else, or let go early, nothing loads.
 */
export function PullToRefresh() {
  const { t } = useTranslation();
  const [pull, setPull] = useState<Pull>({ travel: 0, state: "idle" });
  const loading = useRef(false);

  useEffect(() => {
    if (!installedOnTouch()) return;
    let start: { x: number; y: number } | null = null;
    let decided = false;
    let travel = 0;
    const reset = () => {
      start = null;
      travel = 0;
      setPull({ travel: 0, state: "idle" });
    };
    const onStart = (event: TouchEvent) => {
      start = null;
      const touch = event.touches[0];
      const target = event.target instanceof Element ? event.target : null;
      if (event.touches.length !== 1 || !touch || loading.current) return;
      if (target?.closest(NO_PULL) || !atTop(target)) return;
      start = { x: touch.clientX, y: touch.clientY };
      decided = false;
      travel = 0;
    };
    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!start || !touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (!decided) {
        if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
        decided = true;
        // A swipe sideways or up is the page's own.
        if (dy <= 0 || Math.abs(dx) > dy) {
          start = null;
          return;
        }
      }
      if (!atTop(event.target)) return reset();
      travel = Math.min(MAX_TRAVEL, Math.max(0, dy * RESIST));
      setPull({ travel, state: "pulling" });
    };
    const onEnd = () => {
      if (!start) return;
      start = null;
      if (travel < ARMED_AT) return reset();
      loading.current = true;
      setPull({ travel: ARMED_AT, state: "loading" });
      void loadAgain();
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    window.addEventListener("touchcancel", reset, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", reset);
    };
  }, []);

  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const shown = pull.state !== "idle" || pull.travel > 0;
  const armed = pull.travel >= ARMED_AT;
  // With reduced motion the disc stands at its mark and only fades in with the pull.
  const y = still ? ARMED_AT - DISC : pull.travel - DISC;
  return (
    <>
      <div
        aria-hidden
        data-pull={pull.state}
        data-armed={armed || undefined}
        style={{
          translate: `-50% ${y}px`,
          opacity: Math.min(1, pull.travel / ARMED_AT),
        }}
        className={cn(
          "glass pointer-events-none fixed top-[env(safe-area-inset-top)] left-1/2 z-50 grid size-10 place-items-center rounded-full text-ink shadow-float",
          !shown && "invisible",
          pull.state !== "pulling" && "transition-[translate,opacity] duration-280 ease-out",
        )}
      >
        {pull.state === "loading" ? (
          <Spinner className="size-5" />
        ) : (
          <ArrowDown
            className={cn("size-5", !still && "transition-[rotate] duration-160 ease-out")}
            style={{ rotate: armed ? "180deg" : "0deg" }}
          />
        )}
      </div>
      <p role="status" className="sr-only">
        {pull.state === "loading" ? t("common.refreshing") : ""}
      </p>
    </>
  );
}
