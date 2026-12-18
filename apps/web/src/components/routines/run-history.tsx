import type { Routine, RoutineRun } from "@novogent/api/schemas/routines";
import { foldRuns, type RunGroup } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

import { useRoutineWords } from "./use-words";

const RUNS = 20;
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
  unknown: {
    label: "routines.runs.unknownStatus",
    dot: "border-[1.5px] border-ink-3",
    bar: "h-full bg-fill-3",
  },
};

/**
 * A routine's newest runs, read again every few seconds while one runs or right after Run now.
 * The run history and the strip of recent runs share it.
 */
export function useRoutineRuns(routine: Pick<Routine, "id">, botId: string, fast: boolean) {
  return useQuery({
    ...orpc.routines.runs.queryOptions({
      input: { botId, routineId: routine.id, limit: RUNS },
    }),
    refetchInterval: (query) =>
      fast || query.state.data?.some((run) => run.outcome === "running") ? 4_000 : 60_000,
    meta: { ownErrorState: true },
  });
}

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
  const count = (outcome: Outcome) => recent.filter((run) => run.outcome === outcome).length;
  const tally = [
    ["ok", "routines.detail.tallyOk"],
    ["failed", "routines.detail.tallyFailed"],
    ["quiet", "routines.detail.tallyQuiet"],
    ["running", "routines.detail.tallyRunning"],
    ["unknown", "routines.detail.tallyUnknown"],
  ] as const;
  const words = tally
    .map(([outcome, key]) => (count(outcome) ? t(key, { count: count(outcome) }) : ""))
    .filter(Boolean)
    .join(" · ");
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
          {words ? (
            <span className="truncate text-caption text-ink-2 compact:text-footnote">{words}</span>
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
          <GroupRow group={group} />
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
    <span className="inline-flex h-6 w-24 shrink-0 items-center gap-1.5 rounded-full bg-fill-1 px-2.25 text-caption font-medium compact:text-footnote">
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

function GroupRow({ group }: { group: RunGroup }) {
  const { t } = useTranslation();
  const outcome: Outcome = group.kind === "run" ? group.run.outcome : group.kind;
  const newest = group.kind === "run" ? group.run : group.runs[0];
  let text: ReactNode = null;
  if (group.kind === "quiet") {
    text = <p className="text-ink-2">{t("routines.runs.quiet", { count: group.runs.length })}</p>;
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
  } else if (group.run.outcome === "unknown") {
    text = <p className="text-ink-2">{t("routines.runs.unknown")}</p>;
  } else if (group.run.output) {
    text = <Output text={group.run.output} />;
  }
  return (
    <>
      <StatusPill outcome={outcome} />
      <div className="min-w-0 flex-1 pt-0.5 text-subhead break-words">{text}</div>
      <RunTime run={newest} />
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
