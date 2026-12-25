import type { Routine, RoutineRun } from "@novogent/api/schemas/routines";
import { foldRuns, type RunGroup } from "@novogent/core";
import {
  useRoutineWords,
  useRoutineRuns,
  useRunAgain,
  useRunTally,
  useRunWords,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Play } from "lucide-react";
import { useState, type ReactNode } from "react";

import { useCostOfRoutine } from "@/components/company/work-cost";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";

// The strip of recent runs on a routine's page shows this many.
const STRIP = 8;
// Above this many characters a result opens folded, with "Show all".
const LONG = 600;

type Outcome = RoutineRun["outcome"];

/** How each outcome reads: its words on the status pill and the colour of its dot and bar. */
const LOOK: Record<Outcome, { label: string; dot: string; bar: string }> = {
  running: {
    label: "routines.runs.runningStatus",
    dot: "animate-pulse bg-success",
    bar: "h-full animate-pulse bg-success",
  },
  ok: { label: "routines.runs.ok", dot: "bg-success", bar: "h-full bg-success" },
  failed: { label: "routines.runs.failedStatus", dot: "bg-warning", bar: "h-full bg-warning" },
  quiet: {
    label: "routines.runs.quietStatus",
    dot: "border-[1.5px] border-ink-3",
    bar: "h-2/5 bg-line",
  },
  skipped: {
    label: "routines.runs.skippedStatus",
    dot: "border-[1.5px] border-ink-3",
    bar: "h-2/5 bg-line",
  },
  missed: {
    label: "routines.runs.missedStatus",
    dot: "border-[1.5px] border-warning",
    bar: "h-2/5 bg-warning",
  },
  stopped: { label: "routines.runs.stoppedStatus", dot: "bg-ink-3", bar: "h-full bg-fill-3" },
  cut: { label: "routines.runs.cutStatus", dot: "bg-warning", bar: "h-2/5 bg-success" },
  undelivered: {
    label: "routines.runs.undeliveredStatus",
    dot: "bg-warning",
    bar: "h-full bg-success",
  },
  unchecked: {
    label: "routines.runs.uncheckedStatus",
    dot: "border-[1.5px] border-warning",
    bar: "h-2/5 bg-warning",
  },
  unknown: {
    label: "routines.runs.unknownStatus",
    dot: "border-[1.5px] border-ink-3",
    bar: "h-full bg-fill-3",
  },
};

/**
 * The tile of a routine's last runs: one bar each, oldest to newest, a full green bar for a run
 * that found something, a short grey one for a quiet run and a full amber one for a failure.
 */
export function RunStrip({
  routine,
  botId,
  fast,
}: {
  routine: Routine;
  botId: string;
  fast: boolean;
}) {
  const { t } = useTranslation();
  const runs = useRoutineRuns(routine, botId, fast);
  const recent = (runs.data ?? []).slice(0, STRIP).reverse();
  const words = useRunTally()(recent);
  const label =
    recent.length > 0
      ? t("routines.detail.lastRuns", { count: recent.length })
      : t("routines.detail.runs");
  return (
    <Tile label={label}>
      {runs.isError ? (
        <span className="text-caption text-ink-2 compact:text-footnote">
          {t("routines.runs.loadError")}
        </span>
      ) : runs.isSuccess && recent.length === 0 ? (
        <span className="text-caption text-ink-3 compact:text-footnote">
          {t("routines.runs.none")}
        </span>
      ) : (
        <>
          <span
            role={runs.isSuccess ? "img" : undefined}
            aria-label={runs.isSuccess ? words : undefined}
            className="flex h-5.5 items-end gap-0.75"
          >
            {Array.from({ length: STRIP }, (_, slot) => {
              const run = recent[slot - (STRIP - recent.length)];
              return (
                <span
                  key={slot}
                  className={cn(
                    "flex-1 rounded-sm",
                    run ? LOOK[run.outcome].bar : runs.isPending ? "h-2/5 bg-fill-2" : null,
                  )}
                />
              );
            })}
          </span>
          {/* The line keeps its place while the runs load, so the page under it does not move. */}
          {words || (runs.isPending && routine.lastRun) ? (
            <span className="truncate text-caption text-ink-2 compact:text-footnote">
              {words || "\u00a0"}
            </span>
          ) : null}
        </>
      )}
    </Tile>
  );
}

/** A grey tile of a routine's page: a small label over what it says. */
export function Tile({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1 rounded-xl bg-fill-1 px-4 py-3.5", className)}>
      <span className="truncate text-caption text-ink-3 compact:text-footnote">{label}</span>
      {children}
    </div>
  );
}

/**
 * A routine's newest runs, newest first: each with how it went, what it found, and when; quiet
 * runs and failures in a row told once. Results are the Bot's words as written, shown as text in
 * paragraphs.
 */
export function RunHistory({
  routine,
  botId,
  fast,
}: {
  routine: Routine;
  botId: string;
  /** Read again every few seconds: a run was just started. */
  fast: boolean;
}) {
  const { t } = useTranslation();
  const words = useRoutineWords();
  const runs = useRoutineRuns(routine, botId, fast);
  const cost = useCostOfRoutine(botId, routine.id, routine.running || fast).words;

  if (runs.isPending) return <ListSkeleton rows={2} />;
  if (runs.isError) {
    return (
      <LoadError
        botId={botId}
        message={t("routines.runs.loadError")}
        onRetry={() => void runs.refetch()}
      />
    );
  }
  if (runs.data.length === 0) {
    return (
      <EmptyState quiet className="rounded-xl bg-fill-1 py-6">
        {routine.nextRunAt !== null
          ? t("routines.runs.first", { when: words.moment(routine.nextRunAt) })
          : t("routines.runs.none")}
      </EmptyState>
    );
  }
  return (
    <ol>
      {foldRuns(runs.data).map((group) => (
        <li key={groupKey(group)} className="flex items-start gap-3 py-2.75 hairline-t">
          <GroupRow
            group={group}
            botId={botId}
            routineId={routine.id}
            cost={cost?.ofRuns(
              group.kind === "run" ? [group.run.id] : group.runs.map((run) => run.id),
            )}
          />
        </li>
      ))}
    </ol>
  );
}

const groupKey = (group: RunGroup) =>
  group.kind === "run" ? group.run.id : `${group.kind}-${group.runs[0]?.id ?? ""}`;

function StatusPill({ outcome }: { outcome: Outcome }) {
  const { t } = useTranslation();
  const look = LOOK[outcome];
  return (
    <span className="inline-flex h-6 w-28 shrink-0 items-center gap-1.5 rounded-full bg-fill-1 px-2.25 text-caption font-medium compact:text-footnote">
      <span aria-hidden className={cn("size-1.75 shrink-0 rounded-full", look.dot)} />
      <span className="truncate">{t(look.label)}</span>
    </span>
  );
}

function RunTime({ run }: { run: RoutineRun | undefined }) {
  const words = useRoutineWords();
  const at = run ? (run.startedAt ?? run.endedAt) : null;
  if (at === null) return null;
  return (
    <time
      dateTime={new Date(at).toISOString()}
      className="shrink-0 pt-1 text-caption text-ink-3 tabular-nums compact:text-footnote"
    >
      {words.moment(at)}
    </time>
  );
}

function GroupRow({
  group,
  botId,
  routineId,
  cost,
}: {
  group: RunGroup;
  botId: string;
  routineId: string;
  /** What its runs cost together; nothing while it is not known. */
  cost: string | null | undefined;
}) {
  const { t } = useTranslation();
  const says = useRunWords();
  const again = useRunAgain();
  const outcome: Outcome = group.kind === "run" ? group.run.outcome : group.kind;
  const newest = group.kind === "run" ? group.run : group.runs[0];
  const late = newest ? says.late(newest) : null;
  let text: ReactNode = null;
  if (group.kind === "quiet" || group.kind === "skipped") {
    text = <p className="text-ink-2">{newest ? says.instead(newest, group.runs.length) : null}</p>;
  } else if (group.kind === "failed") {
    text = (
      <>
        <p className="font-medium">{t("routines.runs.failed", { count: group.runs.length })}</p>
        {group.reason ? (
          <p className="text-ink-2">{t("routines.failing.reason", { reason: group.reason })}</p>
        ) : null}
      </>
    );
  } else if (group.run.outcome === "running") {
    text = <p className="text-shimmer">{t("routines.runs.running")}</p>;
  } else if (group.run.output) {
    text = <Output text={group.run.output} />;
  } else {
    text = <p className="text-ink-2">{says.instead(group.run)}</p>;
  }
  return (
    <>
      <StatusPill outcome={outcome} />
      <div className="min-w-0 flex-1 pt-0.5 text-subhead break-words">
        {text}
        {late ? (
          <p data-run-late className="text-footnote text-ink-2">
            {late}
          </p>
        ) : null}
        {outcome === "missed" ? (
          <Button
            data-action="run-missed"
            size="sm"
            icon={<Play strokeWidth={2.5} aria-hidden />}
            busy={again.pending({ botId, routineId })}
            onClick={() => again.start({ botId, routineId })}
            className="mt-2"
          >
            {t("routines.runs.runMissed")}
          </Button>
        ) : null}
      </div>
      <span className="flex shrink-0 flex-col items-end">
        <RunTime run={newest} />
        {cost ? (
          <span
            data-run-cost
            className="text-caption text-ink-2 tabular-nums compact:text-footnote"
          >
            <span className="sr-only">{t("company.usage.work.runCost")}: </span>
            {cost}
          </span>
        ) : null}
      </span>
    </>
  );
}

/** The Bot's result as text: its paragraphs kept, nothing interpreted as markup. */
function Output({ text }: { text: string }) {
  const { t } = useTranslation();
  const long = text.length > LONG;
  const [all, setAll] = useState(false);
  const shown = long && !all ? `${text.slice(0, LONG).trimEnd()}…` : text;
  return (
    <div>
      <div className="space-y-2 leading-[1.6] select-text">
        {shown.split(/\n{2,}/).map((paragraph, i) => (
          <p key={i} className="whitespace-pre-wrap">
            {paragraph}
          </p>
        ))}
      </div>
      {long ? (
        <Button
          variant="accent"
          size="sm"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="mt-1 -ms-3"
        >
          {all ? t("routines.runs.showLess") : t("routines.runs.showAll")}
        </Button>
      ) : null}
    </div>
  );
}
