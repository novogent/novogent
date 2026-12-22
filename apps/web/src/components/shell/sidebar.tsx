import { LIST_WIDTH } from "@novogent/api/schemas/appearance";
import { useTranslation } from "@novogent/i18n";
import { iconButtonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { ChevronsLeft, ChevronsRight } from "lucide-react";
import type { CSSProperties } from "react";

import { RosterBody } from "@/components/roster/body";
import { ListFilter } from "@/components/roster/list-filter";
import { Suggestion } from "@/components/roster/suggestion";
import { TodayWork } from "@/components/roster/today-work";

import { EdgeResizer } from "./edge-resizer";
import { FoldButton } from "./fold-button";
import { NewMenu } from "./new-menu";
import { useShell } from "./shell-context";

const LIST_ID = "chat-list";

/**
 * The wide frame's list column on the chat pages, inside the grey island beside the chat's white
 * panel: "Bots" with the fold and new Bot buttons on the frame's first row, today's work, the All, Working and
 * Waiting pills and the roster's card. Search is the rail's. The fold button, ⌘/Ctrl+B or a drag of
 * its end edge folds it to the faces; the edge sets its width (`width`, applied as `--ng-list-w`).
 * `away` hides it off the chat pages, kept mounted.
 */
export function Sidebar({
  away,
  folded,
  onFold,
  width,
  onResize,
  className,
}: {
  away: boolean;
  folded: boolean;
  onFold: (folded: boolean) => void;
  width: number;
  onResize: (width: number | null) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const { selectedId } = useShell();
  const fold = (
    <FoldButton
      folded={folded}
      onFold={onFold}
      controls={LIST_ID}
      shortcut="foldList"
      labels={{ fold: t("shell.list.fold"), unfold: t("shell.list.unfold") }}
      icons={{ fold: ChevronsLeft, unfold: ChevronsRight }}
      className={iconButtonVariants({ variant: "quiet", size: "md" })}
    />
  );

  return (
    <aside
      id={LIST_ID}
      data-folded={folded ? "" : undefined}
      data-away={away ? "" : undefined}
      style={{ "--ng-list-w": `${width}px` } as CSSProperties}
      className={cn(
        "flex h-full flex-col text-ink transition-[width] duration-200 ease-out [&:has(>[data-dragging])]:transition-none",
        away ? "hidden" : "relative",
        className,
      )}
    >
      {folded ? (
        // Folded, the fold button stands over the new Bot button.
        // Beside a folded rail in a Mac's window the frame's black covers the column's top.
        <div className="island-top:title-bar mt-(--ng-faces-top) flex flex-none flex-col items-center gap-2 pt-4 pb-3.5 island-top:pt-2">
          {fold}
          <NewMenu />
        </div>
      ) : (
        // The margin keeps the row, which moves the window, off the frame's buttons beside it.
        <div className="@container island-top:title-bar island-top:ms-(--ng-notch) flex h-16 flex-none items-center gap-2 ps-5 pe-4 island-top:h-[calc(var(--ng-titlebar-h)-0.5rem)]">
          <h2 className="min-w-0 flex-1 truncate font-heading text-headline @max-[11rem]:sr-only">
            {t("bots.title")}
          </h2>
          <span className="hidden flex-1 @max-[11rem]:block" />
          <div className="flex flex-none items-center gap-1">
            {fold}
            <NewMenu />
          </div>
        </div>
      )}
      <nav
        aria-label={t("shell.sidebar")}
        className={cn(
          "min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-4 [scrollbar-width:none]",
          folded ? "pt-1" : "pt-1.5",
        )}
      >
        <div className="animate-fade">
          {folded ? null : <TodayWork density="compact" />}
          {folded ? null : <ListFilter density="compact" />}
          <RosterBody density="compact" faces={folded} />
          {selectedId && !folded ? <Suggestion density="compact" /> : null}
        </div>
      </nav>
      {/* Its line runs down the gap between the list and the chat's panel. */}
      <EdgeResizer
        column={LIST_ID}
        edge="end"
        variable="--ng-list-w"
        bounds={LIST_WIDTH}
        width={width}
        folded={folded}
        label={t("shell.list.resize")}
        hint={t("shell.list.resizeHint")}
        onResize={onResize}
        onFold={onFold}
        className="inset-y-2 -end-1"
      />
    </aside>
  );
}
