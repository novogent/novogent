import { LIST_WIDTH } from "@novogent/api/schemas/appearance";
import { useTranslation } from "@novogent/i18n";
import { iconButtonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { ChevronsLeft, ChevronsRight } from "lucide-react";
import type { CSSProperties } from "react";

import { RosterBody } from "@/components/roster/body";
import { ListFilter } from "@/components/roster/list-filter";
import { Suggestion } from "@/components/roster/suggestion";
import { useToday } from "@/components/roster/today";
import { TodayWork } from "@/components/roster/today-work";

import { EdgeResizer } from "./edge-resizer";
import { FoldButton } from "./fold-button";
import { NewMenu } from "./new-menu";
import { useShell } from "./shell-context";

const LIST_ID = "chat-list";

/**
 * The wide frame's list column on the chat pages, inside the grey island beside the chat's white
 * panel: the date over "Bots" with the fold and new Bot buttons, today's work, the All, Working and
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
  const today = useToday();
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
        <div className="island-top:title-bar flex flex-none flex-col items-center gap-2 pt-7 pb-3.5">
          {fold}
          <NewMenu />
        </div>
      ) : (
        <div className="island-top:title-bar flex flex-none items-end gap-2 ps-5 pe-4 pt-7 pb-3.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-footnote text-ink-2">{today}</p>
            <h2 className="truncate font-heading text-large">{t("bots.title")}</h2>
          </div>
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
          folded && "pt-1",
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
