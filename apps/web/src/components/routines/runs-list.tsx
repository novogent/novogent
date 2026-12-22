import type { Bot } from "@novogent/api/schemas/bots";
import type { ListedRun } from "@novogent/api/schemas/routines";
import { dayKey, previewPaths, readableLine, routineKey, timeHeader } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Segmented } from "@novogent/ui/components/segmented";
import { Select } from "@novogent/ui/components/select";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { useState } from "react";

import { BotFace } from "@/components/bot-face";
import { Sheet } from "@/components/bot-page/sheet";
import { PreviewProvider } from "@/components/chat/preview-card";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

import { RunDetail, waitingOn } from "./run-detail";

type Filter = "all" | "needs" | "failed";

/** A row of the list: one run, or a routine's quiet runs in a row, told once. */
type Row = { kind: "run"; run: ListedRun } | { kind: "quiet"; runs: ListedRun[] };

const runAt = (run: ListedRun) => run.endedAt ?? run.startedAt ?? 0;

/** A filter's name with how many runs it holds, when it holds any. */
const counted = (label: string, count: number) => (count > 0 ? `${label} · ${count}` : label);

/** Each day's rows, newest first; a routine's quiet runs that follow one another make one row. */
function rowsByDay(runs: readonly ListedRun[]): { day: string; at: number; rows: Row[] }[] {
  const days: { day: string; at: number; rows: Row[] }[] = [];
  for (const run of runs) {
    const at = runAt(run);
    const day = dayKey(at);
    let group = days.at(-1);
    if (!group || group.day !== day) {
      group = { day, at, rows: [] };
      days.push(group);
    }
    const last = group.rows.at(-1);
    if (
      run.outcome === "quiet" &&
      last?.kind === "quiet" &&
      last.runs[0]?.routineId === run.routineId &&
      last.runs[0].botId === run.botId
    ) {
      last.runs.push(run);
    } else if (run.outcome === "quiet") {
      group.rows.push({ kind: "quiet", runs: [run] });
    } else {
      group.rows.push({ kind: "run", run });
    }
  }
  return days;
}

/**
 * Every routine's runs on one page, newest first and by day: what each one found, which ones wait
 * on the person and which failed, filtered by those or by Bot. A run opens in full over the list.
 */
export function RunsList({ bots }: { bots: Bot[] }) {
  const { t, i18n } = useTranslation();
  const [filter, setFilter] = useState<Filter>("all");
  const [bot, setBot] = useState<string>("");
  const [open, setOpen] = useState<ListedRun | null>(null);
  const runs = useQuery({
    ...orpc.routines.recentRuns.queryOptions({ input: { limit: 300 } }),
    refetchInterval: (query) =>
      query.state.data?.some((run) => run.outcome === "running") ? 5_000 : 30_000,
    meta: { ownErrorState: true },
  });
  const botOf = (id: string): Pick<Bot, "id" | "name" | "isDefault" | "hue"> =>
    bots.find((each) => each.id === id) ?? { id, name: id, isDefault: false, hue: null };

  if (runs.isPending) return <ListSkeleton rows={4} />;
  if (runs.isError) {
    return <LoadError message={t("routines.runs.loadError")} onRetry={() => void runs.refetch()} />;
  }
  const all = runs.data;
  const needs = all.filter((run) => waitingOn(run) > 0);
  const failed = all.filter((run) => run.outcome === "failed");
  const shown = (filter === "needs" ? needs : filter === "failed" ? failed : all).filter(
    (run) => !bot || run.botId === bot,
  );
  const withRuns = [...new Set(all.map((run) => run.botId))];
  const now = Date.now();

  return (
    <div className="space-y-4">
      <p className="px-1 text-footnote text-ink-2">{t("routines.runs.intro")}</p>
      <div className="space-y-2">
        <Segmented
          legend={t("routines.runs.title")}
          value={filter}
          options={[
            { value: "all", label: t("routines.runs.all"), name: t("routines.runs.all") },
            {
              value: "needs",
              label: counted(t("routines.runs.needsYou"), needs.length),
              name: t("routines.runs.needsYou"),
            },
            {
              value: "failed",
              label: counted(t("routines.runs.failedFilter"), failed.length),
              name: t("routines.runs.failedFilter"),
            },
          ]}
          onChange={(next) => setFilter(next as Filter)}
        />
        {withRuns.length > 1 ? (
          <Select
            aria-label={t("routines.runs.botFilter")}
            value={bot}
            onValueChange={setBot}
            options={[
              { value: "", label: t("routines.runs.anyBot") },
              ...withRuns.map((id) => ({ value: id, label: botOf(id).name })),
            ]}
            className="w-full sm:w-56"
          />
        ) : null}
      </div>

      {shown.length === 0 ? (
        <EmptyState>
          {all.length === 0 ? t("routines.runs.nothingYet") : t("routines.runs.nothingHere")}
        </EmptyState>
      ) : (
        rowsByDay(shown).map((group) => (
          <section key={group.day} aria-labelledby={`runs-${group.day}`} className="space-y-2">
            <h2 id={`runs-${group.day}`} className="px-4 text-footnote font-semibold text-ink-2">
              {
                timeHeader(group.at, now, i18n.language, {
                  today: t("chat.today"),
                  yesterday: t("chat.yesterday"),
                }).day
              }
            </h2>
            <ol className="card overflow-hidden">
              {group.rows.map((row) => {
                const run = row.kind === "run" ? row.run : row.runs[0];
                if (!run) return null;
                return (
                  <li
                    key={`${routineKey(run.botId, run.routineId)}:${run.id}`}
                    className="not-first:separator-t"
                  >
                    <RunRow
                      row={row}
                      run={run}
                      bot={botOf(run.botId)}
                      onOpen={() => setOpen(run)}
                    />
                  </li>
                );
              })}
            </ol>
          </section>
        ))
      )}

      <Sheet
        open={open !== null}
        onOpenChange={(next) => !next && setOpen(null)}
        title={open?.routine ?? ""}
        width="wide"
      >
        {open ? (
          <PreviewProvider
            value={{
              botId: open.botId,
              botName: botOf(open.botId).name,
              onSend: null,
              paths: previewPaths([open.previews]),
              reports: false,
              version: 0,
            }}
          >
            <RunDetail
              name={open.routine}
              at={runAt(open)}
              text={open.output}
              run={open}
              botName={botOf(open.botId).name}
              heading={false}
            />
          </PreviewProvider>
        ) : null}
      </Sheet>
    </div>
  );
}

function RunRow({
  row,
  run,
  bot,
  onOpen,
}: {
  row: Row;
  run: ListedRun;
  bot: Pick<Bot, "id" | "name" | "isDefault" | "hue">;
  onOpen: () => void;
}) {
  const { t, i18n } = useTranslation();
  const at = runAt(run);
  const time = new Date(at).toLocaleTimeString(i18n.language, {
    hour: "2-digit",
    minute: "2-digit",
  });
  const quiet = row.kind === "quiet";
  const waiting = waitingOn(run);
  const status =
    run.outcome === "failed"
      ? t("routines.runs.failedStatus")
      : run.outcome === "running"
        ? t("routines.runs.runningStatus")
        : run.outcome === "unknown"
          ? t("routines.runs.unknownStatus")
          : null;
  const line = quiet
    ? t("routines.runs.quiet", { count: row.runs.length })
    : run.output
      ? readableLine(run.output)
      : run.reason
        ? t("chat.run.reason", { reason: run.reason })
        : "";
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t("routines.runs.open", { routine: run.routine, time })}
      className="flex min-h-14 w-full items-start gap-3 px-4 py-3 text-start transition-colors duration-100 hover:bg-fill-1"
    >
      <BotFace botId={bot.id} hue={hueForBot(bot)} size={28} />
      <span className={cn("min-w-0 flex-1", quiet && "text-ink-2")}>
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 truncate text-subhead font-medium">{run.routine}</span>
          <span className="hidden flex-none truncate text-footnote text-ink-2 min-[480px]:inline">
            {bot.name}
          </span>
          <time
            dateTime={new Date(at).toISOString()}
            className="ms-auto flex-none text-footnote text-ink-2 tabular-nums"
          >
            {time}
          </time>
        </span>
        {status || line ? (
          <span className="mt-0.5 flex items-start gap-1.5 text-footnote text-ink-2">
            {run.outcome === "failed" ? (
              <TriangleAlert
                className="mt-0.5 size-3.5 flex-none text-danger"
                strokeWidth={2.25}
                aria-hidden
              />
            ) : null}
            <span className="line-clamp-2">
              {status ? <span className="font-medium text-ink">{status}</span> : null}
              {status && line ? " · " : null}
              {line}
            </span>
          </span>
        ) : null}
        {waiting > 0 ? (
          <span className="mt-2 inline-flex rounded-full bg-warning-soft px-2.5 py-0.5 text-footnote font-medium text-ink">
            {t("chat.run.needsYou", { count: waiting })}
          </span>
        ) : null}
      </span>
    </button>
  );
}
