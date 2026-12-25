import type { ListedRun, Routine, RoutineList, RoutineRun } from "@novogent/api/schemas/routines";
import type { BudgetState } from "@novogent/api/schemas/budget";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import {
  dayKey,
  describeMoment,
  describeNext,
  describeSchedule,
  routinesNote,
  type Say,
  type Wording,
} from "../index.ts";
import { type Api, useApi } from "./api.ts";
import { changeCached } from "./change-cached.ts";

/** The shared routine wording in the app's language, refreshed every minute. */
export function useRoutineWords() {
  const { t, i18n } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const say: Say = (key, values) => (values ? t(key, values) : t(key));
  const words: Wording = { say, locale: i18n.language, now };
  return {
    words,
    now,
    schedule: (routine: Parameters<typeof describeSchedule>[0]) => describeSchedule(routine, words),
    next: (routine: Pick<Routine, "schedule" | "nextRunAt">) =>
      routine.nextRunAt === null ? null : describeNext(routine.nextRunAt, routine.schedule, words),
    moment: (at: number, withTime = true) => describeMoment(at, words, withTime),
    /** The routine's name; a company review keeping Novogent's name reads in the person's language. */
    name: (routine: Pick<Routine, "name" | "review">) =>
      routine.review ? t(`company.reports.kind.${routine.review}`) : routine.name,
  };
}

/** The sentence for a refused or failed change: Hermes's own reason when it gave one. */
export function useFailureText(): (error: unknown, fallback: string) => string {
  const { t } = useTranslation();
  return (error, fallback) => {
    if (error instanceof ORPCError && error.code === "ROUTINE_REFUSED") {
      const data: unknown = error.data;
      const reason =
        data && typeof data === "object" && "reason" in data && typeof data.reason === "string"
          ? data.reason
          : "";
      return reason ? t("routines.refused", { reason }) : t("routines.refusedPlain");
    }
    return fallback;
  };
}

/** How often a Bot's routines are read again: soon while one runs, else every half minute. */
const listRefresh = (data: RoutineList | undefined) =>
  data?.routines.some((routine) => routine.running) ? 5_000 : 30_000;

/** A Bot's routines, read again soon while one of them runs. */
export function useBotRoutines(botId: string): UseQueryResult<RoutineList> {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.routines.list.queryOptions({ input: { botId } }),
    refetchInterval: (query) => listRefresh(query.state.data),
    meta: { ownErrorState: true },
  });
}

/** A Bot's routines for a summary, read once; `routines` is null while they are not known. */
export function useRoutineSummary(botId: string) {
  const { orpc } = useApi();
  const list = useQuery({
    ...orpc.routines.list.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  return {
    pending: list.isPending,
    routines: list.data?.routines ?? null,
    offline: list.data?.offline.includes(botId) === true,
  };
}

/** Whether the Bot's results can wait for a review, asked once `open`. */
export function useReviewOffered(botId: string, open: boolean): boolean {
  const { orpc } = useApi();
  const choices = useQuery({
    ...orpc.routines.choices.queryOptions({ input: { botId } }),
    enabled: open,
  });
  return choices.data?.review === true;
}

/** Every Bot's routines, read again soon while one of them runs. */
export function useEveryRoutine(): UseQueryResult<RoutineList> {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.routines.all.queryOptions(),
    refetchInterval: (query) => listRefresh(query.state.data),
    meta: { ownErrorState: true },
  });
}

/** The newest runs of every routine, or of one Bot's, read again soon while one is under way. */
export function useRecentRuns(input: {
  botId?: string;
  limit: number;
}): UseQueryResult<ListedRun[]> {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.routines.recentRuns.queryOptions({ input }),
    refetchInterval: (query) =>
      query.state.data?.some((run) => run.outcome === "running") ? 5_000 : 30_000,
    meta: { ownErrorState: true },
  });
}

const RUNS = 20;

/**
 * A routine's newest runs, read again every few seconds while one runs or right after Run now
 * (`fast`). The run history and the strip of recent runs share it.
 */
export function useRoutineRuns(
  routine: Pick<Routine, "id">,
  botId: string,
  fast: boolean,
): UseQueryResult<RoutineRun[]> {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.routines.runs.queryOptions({ input: { botId, routineId: routine.id, limit: RUNS } }),
    refetchInterval: (query) =>
      fast || query.state.data?.some((run) => run.outcome === "running") ? 4_000 : 60_000,
    meta: { ownErrorState: true },
  });
}

const TALLY = [
  ["ok", "routines.detail.tallyOk"],
  ["failed", "routines.detail.tallyFailed"],
  ["missed", "routines.detail.tallyMissed"],
  ["stopped", "routines.detail.tallyStopped"],
  ["cut", "routines.detail.tallyCut"],
  ["undelivered", "routines.detail.tallyUndelivered"],
  ["unchecked", "routines.detail.tallyUnchecked"],
  ["quiet", "routines.detail.tallyQuiet"],
  ["skipped", "routines.detail.tallySkipped"],
  ["running", "routines.detail.tallyRunning"],
  ["unknown", "routines.detail.tallyUnknown"],
] as const;

/** How many of the runs went each way, in one line: "5 done · 1 failed". */
export function useRunTally(): (runs: readonly Pick<RoutineRun, "outcome">[]) => string {
  const { t } = useTranslation();
  return (runs) =>
    TALLY.map(([outcome, key]) => {
      const count = runs.filter((run) => run.outcome === outcome).length;
      return count ? t(key, { count }) : "";
    })
      .filter(Boolean)
      .join(" · ");
}

/** How a routine's newest run went, for a routine with no run ahead to name. */
export function lastRunText(
  routine: Routine,
  t: ReturnType<typeof useTranslation>["t"],
  moment: (at: number) => string,
): string {
  const last = routine.lastRun;
  if (!last) return t("routines.card.never");
  const when = moment(last.at);
  switch (last.outcome) {
    case "ok":
      return t("routines.card.lastOk", { when });
    case "failed":
      return t("routines.card.lastFailed", { when });
    case "undelivered":
      return t("routines.card.lastUndelivered", { when });
    case "stopped":
      return t("routines.card.lastStopped", { when });
    case null:
      return t("routines.card.lastAt", { when });
  }
}

/** The decisions a run brought that nobody has answered yet. */
export const waitingOn = (run: Pick<ListedRun, "decisions"> | undefined): number =>
  run?.decisions.filter((decision) => decision.pending).length ?? 0;

/** When a listed run ended, or started while it is under way. */
export const runAt = (run: Pick<ListedRun, "startedAt" | "endedAt">): number =>
  run.endedAt ?? run.startedAt ?? 0;

/** A row of the list of runs: one run, or a routine's quiet or skipped runs in a row, told once. */
export type RunListRow =
  | { kind: "run"; run: ListedRun }
  | { kind: "quiet" | "skipped"; runs: ListedRun[] };

/** Each day's rows, newest first; a routine's quiet or skipped runs in a row make one. */
export function rowsByDay(
  runs: readonly ListedRun[],
): { day: string; at: number; rows: RunListRow[] }[] {
  const days: { day: string; at: number; rows: RunListRow[] }[] = [];
  for (const run of runs) {
    const at = runAt(run);
    const day = dayKey(at);
    let group = days.at(-1);
    if (!group || group.day !== day) {
      group = { day, at, rows: [] };
      days.push(group);
    }
    const last = group.rows.at(-1);
    if (run.outcome !== "quiet" && run.outcome !== "skipped") {
      group.rows.push({ kind: "run", run });
    } else if (
      last?.kind === run.outcome &&
      last.runs[0]?.routineId === run.routineId &&
      last.runs[0].botId === run.botId
    ) {
      last.runs.push(run);
    } else {
      group.rows.push({ kind: run.outcome, runs: [run] });
    }
  }
  return days;
}

type RunOf = Pick<ListedRun, "botId" | "routineId">;

/** Stops a routine's run in progress. Hermes ends it at its next check, so it may show a while. */
export function useStopRun() {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const failureText = useFailureText();
  const mutation = useMutation(
    orpc.routines.stop.mutationOptions({
      onSuccess: ({ stopped }) =>
        tell({
          tone: "success",
          text: t(stopped ? "routines.detail.stopped" : "routines.detail.notRunning"),
        }),
      onError: (error) =>
        tell({ tone: "error", text: failureText(error, t("routines.detail.stopFailed")) }),
      onSettled: () => void queryClient.invalidateQueries({ queryKey: orpc.routines.key() }),
    }),
  );
  return {
    pending: (run: RunOf) =>
      mutation.isPending &&
      mutation.variables?.botId === run.botId &&
      mutation.variables.routineId === run.routineId,
    stop: ({ botId, routineId }: RunOf) => mutation.mutate({ botId, routineId }),
  };
}

/** Starts a run's routine again, with a notice either way; the lists read again once it started. */
export function useRunAgain() {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const failureText = useFailureText();
  const mutation = useMutation(orpc.routines.runNow.mutationOptions());
  return {
    pending: (run: RunOf) =>
      mutation.isPending &&
      mutation.variables?.botId === run.botId &&
      mutation.variables.routineId === run.routineId,
    start: (run: RunOf, onStarted?: () => void) =>
      mutation.mutate(
        { botId: run.botId, routineId: run.routineId },
        {
          onSuccess: () => {
            onStarted?.();
            tell({ tone: "success", text: t("chat.run.started") });
            void queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
          },
          onError: (error) =>
            tell({ tone: "error", text: failureText(error, t("chat.run.startFailed")) }),
        },
      ),
  };
}

type SetOn = Api["client"]["routines"]["setOn"];

/**
 * Turning a routine on or off shows at once and rolls back if Hermes refuses; every change reads
 * the routines again, the list of every Bot's routines included. `send` replaces the plain call
 * where one has to outlive its page.
 */
export function useRoutineToggle(send?: (input: Parameters<SetOn>[0]) => ReturnType<SetOn>) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const failureText = useFailureText();

  // The Bot's own list and the list of every Bot's routines both show the routine.
  const patch = async (routine: Pick<Routine, "botId" | "id">, status: Routine["status"]) => {
    const keys = [
      orpc.routines.list.queryKey({ input: { botId: routine.botId } }),
      orpc.routines.all.queryKey(),
    ];
    const matches = (r: Routine) => r.id === routine.id && r.botId === routine.botId;
    const before = await Promise.all(
      keys.map((key) =>
        changeCached<RoutineList>(queryClient, key, (list) => ({
          ...list,
          routines: list.routines.map((r) => (matches(r) ? { ...r, status } : r)),
        })),
      ),
    );
    return () =>
      keys.forEach((key, i) => {
        const previous = before[i]?.routines.find(matches);
        if (!previous) return;
        queryClient.setQueryData<RoutineList>(
          key,
          (list) =>
            list && {
              ...list,
              routines: list.routines.map((r) =>
                matches(r) && r.status === status ? { ...r, status: previous.status } : r,
              ),
            },
        );
      });
  };

  const mutation = useMutation(
    orpc.routines.setOn.mutationOptions({
      mutationFn: (input) => (send ?? client.routines.setOn)(input),
      onMutate: ({ botId, routineId, on }) => patch({ botId, id: routineId }, on ? "on" : "paused"),
      onError: (error, _input, undo) => {
        undo?.();
        tell({ tone: "error", text: failureText(error, t("routines.toggleFailed")) });
      },
      onSettled: () => void queryClient.invalidateQueries({ queryKey: orpc.routines.key() }),
    }),
  );
  return {
    pending: (routine: Routine) =>
      mutation.isPending &&
      mutation.variables?.botId === routine.botId &&
      mutation.variables.routineId === routine.id,
    toggle: (routine: Routine, on: boolean) => {
      mutation.mutate({ botId: routine.botId, routineId: routine.id, on });
    },
  };
}

/**
 * What the Bot page's routines tile says: "2 on", "Paused" (every routine paused, or the company),
 * "None yet", "Needs a look", or "Not running" while Hermes's scheduler is stopped; no note while
 * the routines are unknown.
 */
export function useRoutinesNote(botId: string): { label: string; note?: string; live?: boolean } {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const list = useQuery({
    ...orpc.routines.list.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const budget = useQuery({
    ...orpc.budget.state.queryOptions(),
    staleTime: 60_000,
    meta: { ownErrorState: true },
    select: (state: BudgetState) => Boolean(state.paused),
  });
  const label = t("routines.tile.label");
  if (!list.data) return { label };
  const note = routinesNote(list.data, budget.data === true);
  return note.kind === "on"
    ? { label, note: t("routines.tile.on", { count: note.count }), live: true }
    : { label, note: t(`routines.tile.${note.kind}`) };
}
