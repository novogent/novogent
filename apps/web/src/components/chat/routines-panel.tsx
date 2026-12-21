import type { ListedRun, Routine } from "@novogent/api/schemas/routines";
import { readableLine, routineKey } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { AlarmClock, ChevronRight, Plus, TriangleAlert } from "lucide-react";

import { listRefresh } from "@/components/routines/actions";
import { waitingOn } from "@/components/routines/run-detail";
import { useRoutineWords } from "@/components/routines/use-words";
import { ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

import type { PanelRun } from "./panel-run";

const heading = "px-1 pb-1.5 text-footnote font-semibold text-ink-2";
const row =
  "flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-subhead text-ink-2 transition-colors duration-100 hover:bg-fill-1 hover:text-ink";
const twoLines =
  "flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-start transition-colors duration-100 hover:bg-fill-1";

/** How many of the Bot's latest runs the tab lists; the Runs page holds the rest. */
const RUNS_SHOWN = 12;

const runAt = (run: ListedRun) => run.endedAt ?? run.startedAt ?? 0;

/**
 * The Bot's routines beside its chat: each with when it runs next or how it last went, a way to
 * add one, and the Bot's latest runs, newest first. A routine opens its own page; a run opens over
 * the tab, as a result's card in the chat does, so the chat stays where it was.
 */
export function RoutinesPanel({
  botId,
  name,
  onRun,
}: {
  botId: string;
  name: string;
  onRun: (run: PanelRun) => void;
}) {
  const { t } = useTranslation();
  const list = useQuery({
    ...orpc.routines.list.queryOptions({ input: { botId } }),
    refetchInterval: (query) => listRefresh(query.state.data),
    meta: { ownErrorState: true },
  });
  // The same read the chat makes for its cards, so the two share it.
  const runs = useQuery({
    ...orpc.routines.recentRuns.queryOptions({ input: { botId, limit: 80 } }),
    refetchInterval: (query) =>
      query.state.data?.some((run) => run.outcome === "running") ? 5_000 : 30_000,
    meta: { ownErrorState: true },
  });
  const routines = list.data?.routines ?? [];
  const offline = list.data?.offline.includes(botId);
  const latest = (runs.data ?? []).slice(0, RUNS_SHOWN);

  return (
    <div className="flex flex-col gap-5 px-3 pt-1">
      <section aria-labelledby="routines-panel-list">
        <h3 id="routines-panel-list" className={heading}>
          {t("chat.panel.routines")}
        </h3>
        {list.isPending ? (
          <ListSkeleton rows={2} />
        ) : list.isError ? (
          <LoadError
            botId={botId}
            message={t("routines.loadError")}
            onRetry={() => void list.refetch()}
          />
        ) : offline ? (
          <p role="status" className="px-1 text-footnote text-ink-2">
            {t("routines.tile.offline")}
          </p>
        ) : (
          <ul className="flex flex-col gap-px">
            {routines.length === 0 ? (
              <li className="px-1 pb-1 text-footnote text-ink-3">
                {t("chat.routinesPanel.none", { name })}
              </li>
            ) : null}
            {routines.map((routine) => (
              <li key={routineKey(routine.botId, routine.id)}>
                <RoutineRow routine={routine} />
              </li>
            ))}
            <li>
              <Link
                to="/bots/$botId/routines"
                params={{ botId }}
                search={{ new: true }}
                data-routines-panel="new"
                className={row}
              >
                <Plus aria-hidden className="size-4 flex-none" strokeWidth={1.85} />
                <span className="min-w-0 flex-1 truncate">{t("routines.newRoutine")}</span>
              </Link>
            </li>
          </ul>
        )}
      </section>

      {offline && !latest.length ? null : (
        <section aria-labelledby="routines-panel-runs">
          <h3 id="routines-panel-runs" className={heading}>
            {t("chat.routinesPanel.runs")}
          </h3>
          {runs.isPending ? (
            <ListSkeleton rows={3} />
          ) : runs.isError ? (
            <LoadError
              botId={botId}
              message={t("routines.runs.loadError")}
              onRetry={() => void runs.refetch()}
            />
          ) : latest.length === 0 ? (
            <p className="px-1 text-footnote text-ink-3">{t("chat.routinesPanel.noRuns")}</p>
          ) : (
            <ul className="flex flex-col gap-px">
              {latest.map((run) => (
                <li key={`${routineKey(run.botId, run.routineId)}:${run.id}`}>
                  <RunRow run={run} onOpen={onRun} />
                </li>
              ))}
              <li>
                <Link to="/routines" search={{ view: "runs" }} className={row}>
                  <span className="min-w-0 flex-1 truncate">{t("chat.routinesPanel.allRuns")}</span>
                  <ChevronRight aria-hidden className="size-4 flex-none" strokeWidth={1.85} />
                </Link>
              </li>
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

/** A routine: its name, when it runs, and what is next or that it stopped or keeps failing. */
function RoutineRow({ routine }: { routine: Routine }) {
  const { t } = useTranslation();
  const words = useRoutineWords();
  const failing = routine.failing !== null && routine.status === "on";
  const next = routine.status === "on" ? words.next(routine) : null;
  const state = routine.running
    ? t("routines.card.running")
    : routine.status === "paused"
      ? t("routines.card.paused")
      : routine.status === "done"
        ? t("routines.card.done")
        : next
          ? t("routines.card.next", { when: next })
          : null;
  return (
    <Link
      to="/bots/$botId/routines/$routineId"
      params={{ botId: routine.botId, routineId: routine.id }}
      data-routines-panel="routine"
      className={twoLines}
    >
      {failing ? (
        <TriangleAlert
          aria-hidden
          className="mt-0.5 size-4 flex-none text-danger"
          strokeWidth={2}
        />
      ) : (
        <AlarmClock aria-hidden className="mt-0.5 size-4 flex-none text-ink-2" strokeWidth={1.85} />
      )}
      <span className={cn("min-w-0 flex-1", routine.status !== "on" && "text-ink-2")}>
        <span className="block truncate text-subhead font-medium">{words.name(routine)}</span>
        <span className="block truncate text-footnote text-ink-2 tabular-nums">
          {words.schedule(routine)}
          {state ? ` · ${state}` : null}
        </span>
      </span>
    </Link>
  );
}

/** A run: its routine and time, its first words or how it ended, and what it waits on. */
function RunRow({ run, onOpen }: { run: ListedRun; onOpen: (run: PanelRun) => void }) {
  const { t } = useTranslation();
  const words = useRoutineWords();
  const at = runAt(run);
  const waiting = waitingOn(run);
  const line =
    run.outcome === "running"
      ? t("routines.runs.running")
      : run.outcome === "failed"
        ? run.reason
          ? t("chat.run.reason", { reason: run.reason })
          : t("routines.runs.failedStatus")
        : run.outcome === "quiet"
          ? t("routines.runs.quietLine")
          : run.output
            ? readableLine(run.output)
            : t("chat.run.noResult");
  return (
    <button
      type="button"
      data-routines-panel="run"
      onClick={() =>
        onOpen({
          key: `run-${routineKey(run.botId, run.routineId)}:${run.id}`,
          name: run.routine,
          at,
          text: run.output,
          run,
        })
      }
      className={twoLines}
    >
      {run.outcome === "failed" ? (
        <TriangleAlert
          aria-hidden
          className="mt-0.5 size-4 flex-none text-danger"
          strokeWidth={2}
        />
      ) : (
        <span aria-hidden className="mt-0.5 flex size-4 flex-none items-center justify-center">
          <span
            className={cn(
              "size-2 rounded-full",
              run.outcome === "running" ? "animate-pulse bg-accent" : "bg-ink-3",
            )}
          />
        </span>
      )}
      <span className={cn("min-w-0 flex-1", run.outcome === "quiet" && "text-ink-2")}>
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 truncate text-subhead font-medium">{run.routine}</span>
          <span className="ms-auto flex-none text-caption text-ink-3 tabular-nums">
            {words.moment(at)}
          </span>
        </span>
        <span className="line-clamp-2 text-footnote text-ink-2">{line}</span>
        {waiting > 0 ? (
          <span className="mt-1.5 inline-flex rounded-full bg-warning-soft px-2 py-0.5 text-caption font-medium text-ink">
            {t("chat.run.needsYou", { count: waiting })}
          </span>
        ) : null}
      </span>
    </button>
  );
}
