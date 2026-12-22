import { todaysWork } from "@novogent/core";
import { joinList, useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CalendarCheck } from "lucide-react";
import { useMemo } from "react";

import { useBoardLive } from "@/components/board/live";
import { useShell } from "@/components/shell/shell-context";
import { orpc } from "@/utils/orpc";

import type { Density } from "./row";

/**
 * Today's work over the Bots: the open tasks on the board by name, the ones worked on first, and
 * how many are done since midnight out of all of today's, opening the board. A partial list
 * shows what is known without claiming a company-wide total.
 */
export function TodayWork({ density }: { density: Density }) {
  const { t, i18n } = useTranslation();
  const { roster } = useShell();
  useBoardLive();
  const board = useQuery({ ...orpc.board.list.queryOptions(), meta: { ownErrorState: true } });
  const work = useMemo(
    () => (board.data ? todaysWork(board.data, roster.now) : null),
    [board.data, roster.now],
  );
  const partial = board.data && board.data.offline.length > 0;
  if (!work && !partial) return null;
  const roomy = density === "roomy";
  const line = work?.open.length
    ? joinList(
        work.open.slice(0, 3).map((task) => task.title),
        i18n.language,
      )
    : partial
      ? null
      : t("roster.today.allDone");

  return (
    <Link
      to="/board"
      data-today-work
      className={cn(
        "pressable flex items-center gap-3 bg-elevated text-start shadow-card transition-colors duration-150 hover:bg-elevated-hover",
        roomy
          ? "mx-4 mb-4 rounded-3xl py-3.5 ps-3.5 pe-4"
          : "mx-4 mb-3.5 rounded-3xl py-3 ps-3 pe-3.5",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "grid flex-none place-items-center rounded-xl bg-highlight text-highlight-ink",
          roomy ? "size-11" : "size-10",
        )}
      >
        <CalendarCheck className="size-5" strokeWidth={1.8} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate font-heading text-title">{t("roster.today.title")}</span>
        {line ? <span className="truncate text-footnote text-ink-2">{line}</span> : null}
        {partial ? <span className="text-footnote text-ink-2">{t("board.offline")}</span> : null}
      </span>
      {work && !partial ? (
        <span className={cn("flex flex-none flex-col gap-1.5", roomy ? "w-19" : "w-16")}>
          <span className="text-end text-footnote tabular-nums">
            <span className="sr-only">
              {t("roster.today.progress", { done: work.done, total: work.total })}
            </span>
            <span aria-hidden>
              <span className="font-heading">{work.done}</span>
              <span className="text-ink-3"> / {work.total}</span>
            </span>
          </span>
          <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-fill-3">
            <span
              className="block h-full rounded-full bg-accent transition-[width] duration-300"
              style={{ width: `${(work.done / work.total) * 100}%` }}
            />
          </span>
        </span>
      ) : null}
    </Link>
  );
}
