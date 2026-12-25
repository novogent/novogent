import type { RoutineRun } from "@novogent/api/schemas/routines";
import { useTranslation } from "@novogent/i18n";

import { connectionName } from "../connections/catalog.ts";
import { useRoutineWords } from "./routines.ts";

type Run = Pick<RoutineRun, "outcome" | "startedAt" | "reason" | "dueAt" | "times" | "source">;

const MINUTE_MS = 60_000;

/** The largest whole unit a delay reads in: minutes under an hour, hours under two days, else days. */
export function lateness(ms: number): { unit: "Minutes" | "Hours" | "Days"; count: number } {
  const minutes = Math.max(1, Math.round(ms / MINUTE_MS));
  if (minutes < 60) return { unit: "Minutes", count: minutes };
  const hours = Math.round(minutes / 60);
  return hours < 48
    ? { unit: "Hours", count: hours }
    : { unit: "Days", count: Math.round(hours / 24) };
}

/** How a routine's run went in words, the same on every screen that lists or opens one. */
export function useRunWords() {
  const { t } = useTranslation();
  const { moment } = useRoutineWords();
  return {
    /** The outcome in a word or two, where it is not simply done. */
    status: (run: Run): string | null =>
      run.outcome === "ok" ||
      run.outcome === "quiet" ||
      run.outcome === "skipped" ||
      run.outcome === "unchecked"
        ? null
        : t(`routines.runs.${run.outcome}Status`),
    /** What stands where a run's result would be; `count` for runs in a row told as one. */
    instead: (run: Run, count = 1): string | null => {
      switch (run.outcome) {
        case "running":
          return t("routines.runs.running");
        case "quiet":
          return t("routines.runs.quiet", { count });
        case "skipped":
          return t("routines.runs.skipped", { count });
        case "missed": {
          const times = run.times ?? 1;
          if (run.dueAt === undefined) return t("routines.runs.missed", { count: times });
          return t("routines.runs.missedSince", {
            count: times,
            when: moment(run.dueAt, times === 1),
          });
        }
        case "stopped":
          return t("routines.runs.stopped");
        case "cut":
          return t("routines.runs.cut");
        case "failed":
          return run.reason ? t("chat.run.reason", { reason: run.reason }) : null;
        case "unknown":
          return t("routines.runs.unknown");
        case "unchecked":
          return run.source
            ? t("routines.runs.unchecked", { source: connectionName(run.source) })
            : t("routines.runs.uncheckedWeb");
        default:
          return null;
      }
    },
    /** "Ran 6 hours late", for a run that started well after its time. */
    late: (run: Run): string | null => {
      if (run.outcome === "missed" || run.dueAt === undefined || run.startedAt === null)
        return null;
      const { unit, count } = lateness(run.startedAt - run.dueAt);
      return t(`routines.runs.late${unit}`, { count });
    },
  };
}
