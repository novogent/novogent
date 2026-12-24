import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { Maximize2, PanelLeft } from "lucide-react";

import { useForYou } from "@/components/for-you/use-for-you";
import { useTitleBar } from "@/lib/title-bar";

import { CountPill } from "./chats-badge";
import { FoldButton } from "./fold-button";
import { HistoryButtons, RAIL_CONTROL } from "./history-buttons";

/** The page rail's element, which the fold button here folds. */
export const RAIL_ID = "page-rail";

// Where the black steps out over the island, its corner is round and the island's two corners
// beside it are drawn in the black, so the island keeps one unbroken edge.
const NOTCH =
  "rounded-ee-2xl before:pointer-events-none before:absolute before:start-full before:top-(--ng-frame-top) before:bg-[radial-gradient(circle_farthest-side_at_100%_100%,transparent_calc(100%_-_0.5px),var(--ng-frame)_100%)] after:pointer-events-none after:absolute after:start-(--ng-rail-w) after:top-full after:size-5 after:bg-[radial-gradient(circle_farthest-side_at_100%_100%,transparent_calc(100%_-_0.5px),var(--ng-frame)_100%)]";

/**
 * The start of the wide frame's first row, on its black over the page rail: a Mac's window buttons
 * in the desktop app, the rail's fold button, and back and forward. The fold button holds its
 * place whether the rail is open or folded, so the rail can be narrower than the window's buttons; `notch` says the
 * row then reaches past it over the island, up to the panel's gap when the list is `faces`. With
 * the columns `hidden` it stands on the strip over the island: the button that brings them back,
 * with what waits for the person beside it, then back and forward.
 */
export function FrameNav({
  folded,
  onFold,
  history,
  notch,
  hidden,
  onHide,
}: {
  folded: boolean;
  onFold: (folded: boolean) => void;
  hidden: boolean;
  onHide: (hidden: boolean) => void;
  /** Whether the row has room for back and forward; the rail holds them otherwise. */
  history: boolean;
  notch: "full" | "faces" | null;
}) {
  const { t } = useTranslation();
  const { overlay } = useTitleBar();
  const { count: waiting } = useForYou();
  return (
    <div
      data-frame-nav
      className={cn(
        "scheme-dark absolute start-0 top-0 z-20 flex h-(--ng-nav-h) w-(--ng-nav-w) text-ink",
        // Over the whole strip it lets a press through to the window's menu button at its end.
        hidden ? "pointer-events-none [&_:is(a,button)]:pointer-events-auto" : "bg-frame",
        overlay && "title-bar",
        notch && NOTCH,
        // The faces leave only the panel's 8 px gap beside the black.
        notch && (notch === "faces" ? "before:size-2" : "before:size-5"),
      )}
    >
      <div
        className={cn(
          "flex flex-1 items-center gap-0.5 ps-[max(0.8125rem,var(--ng-titlebar-start))] pointer-coarse:ps-[max(0.375rem,var(--ng-titlebar-start))]",
          // Centred with the list's head and the open page's bar, 2.5rem down; in the desktop app, in
          // the title bar's height, where the system centres the window's buttons.
          overlay ? "h-(--ng-titlebar-h)" : hidden ? "h-full" : "mt-3 h-14",
        )}
      >
        {hidden ? null : (
          <FoldButton
            folded={folded}
            onFold={onFold}
            controls={RAIL_ID}
            shortcut="foldRail"
            labels={{ fold: t("shell.rail.fold"), unfold: t("shell.rail.unfold") }}
            icons={{ fold: PanelLeft, unfold: PanelLeft }}
            className={cn(RAIL_CONTROL, "size-7.5")}
          />
        )}
        {/* One button in both states, so it keeps the focus of the press that moved the columns. */}
        {hidden || !folded ? (
          <FoldButton
            folded={hidden}
            onFold={onHide}
            controls={RAIL_ID}
            shortcut="hideColumns"
            labels={{ fold: t("shell.columns.hide"), unfold: t("shell.columns.show") }}
            icons={{ fold: Maximize2, unfold: PanelLeft }}
            className={cn(RAIL_CONTROL, "size-7.5")}
          />
        ) : null}
        {hidden && waiting > 0 ? (
          <Link
            to="/waiting"
            aria-label={t("shell.badge.waiting", { count: waiting })}
            title={t("shell.badge.waiting", { count: waiting })}
            className="pressable grid min-h-7.5 min-w-7.5 place-items-center rounded-full pointer-coarse:min-h-11 pointer-coarse:min-w-11"
          >
            <CountPill count={waiting} />
          </Link>
        ) : null}
        {/* Over the open rail back and forward stand at its end, in line with its rows'. */}
        {history || hidden ? (
          <HistoryButtons className={folded || hidden ? undefined : "ms-auto me-2.5"} />
        ) : null}
      </div>
    </div>
  );
}
