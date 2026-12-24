import type { Bot } from "@novogent/api/schemas/bots";
import type { GoalsState, GoalView, Measurement, WorkItem } from "@novogent/api/schemas/goals";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { dateFormat, numberFrom, numberText, rosterWords } from "../index.ts";
import { useApi } from "./api.ts";

/** A goal's number in the person's language, with up to two decimals. */
export function useGoalNumber(): (value: number) => string {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  return useMemo(() => {
    const format = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
    return (value: number) => format.format(value);
  }, [language]);
}

/** A share of a target as the person's language writes a percent. */
export function usePercent(): (share: number) => string {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  return useMemo(() => {
    const format = new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 0 });
    return (share: number) => format.format(share);
  }, [language]);
}

const STATUSES = [
  "triage",
  "todo",
  "ready",
  "running",
  "blocked",
  "scheduled",
  "done",
  "archived",
] as const;

/** Where a goal's card stands; `unknown` for a card the board no longer names. */
export type WorkStatus = (typeof STATUSES)[number] | "unknown";

export const workStatus = (item: WorkItem): WorkStatus =>
  STATUSES.find((status) => status === item.status) ?? "unknown";

/** The order a goal's tally names its work in: what needs a hand first, what is over last. */
const TALLY: readonly WorkStatus[] = [
  "blocked",
  "running",
  "ready",
  "todo",
  "triage",
  "scheduled",
  "done",
  "archived",
  "unknown",
];

/** How many cards stand in each place, without the empty ones. */
export const workTally = (work: readonly WorkItem[]): { status: WorkStatus; count: number }[] =>
  TALLY.map((status) => ({
    status,
    count: work.filter((item) => workStatus(item) === status).length,
  })).filter((each) => each.count > 0);

/** Every card of a goal: its projects' and its own. */
export const goalWork = (goal: GoalView): WorkItem[] => [
  ...goal.projects.flatMap((project) => project.work),
  ...goal.work,
];

/** This week's value as a share of the target, or null before a value is read. */
export const goalShare = (goal: GoalView): number | null =>
  goal.thisWeek && goal.target > 0 ? goal.thisWeek.value / goal.target : null;

/** The Bots on a goal: the one that read its value, then whoever handed or took its work. */
export const goalOwners = (goal: GoalView): string[] => [
  ...new Set(
    [
      goal.thisWeek?.by.kind === "bot" ? goal.thisWeek.by.id : null,
      ...goalWork(goal).flatMap((item) => [item.assignee, item.assignedBy]),
    ].filter((id) => id !== null),
  ),
];

/** Who read the goal's value, when, and from which file; or that nobody has read it yet. */
export function useReadLine(): (goal: GoalView, bots: readonly Bot[]) => string {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const words = useMemo(
    () => rosterWords((key, values) => t(key, values ?? {}), language),
    [t, language],
  );
  return (goal, bots) => {
    const read = goal.thisWeek;
    const line = read
      ? read.by.kind === "bot" && read.by.id
        ? t("company.goals.readBy", {
            bot: bots.find((bot) => bot.id === read.by.id)?.name ?? read.by.id,
            time: words.time(read.at, Date.now()),
          })
        : words.time(read.at, Date.now())
      : t("company.goals.notRead");
    return [line, goal.sourceFile].filter(Boolean).join(" · ");
  };
}

/** A project's count of cards, with how many are done and stuck. */
export function useWorkLine(): (work: readonly WorkItem[]) => string {
  const { t } = useTranslation();
  return (work) => {
    if (work.length === 0) return t("company.goals.noWork");
    const finished = work.filter((item) => item.status === "done").length;
    const stuck = work.filter((item) => item.status === "blocked").length;
    return [
      t("company.goals.tasks", { count: work.length }),
      finished > 0 ? t("company.goals.doneCount", { count: finished }) : null,
      stuck > 0 ? t("company.goals.blockedCount", { count: stuck }) : null,
    ]
      .filter(Boolean)
      .join(" · ");
  };
}

/**
 * Where a goal's readings fall on a 100 by 100 field, oldest first, spaced by when they were read:
 * the value axis runs from a little under the lowest reading to the target or the highest reading,
 * so the climb shows and the target's line stays inside, with room above it for its label.
 */
export function readingsShape(points: readonly Measurement[], target: number) {
  const values = points.map((point) => point.value);
  const top = Math.max(target, ...values);
  const low = Math.min(...values);
  const under = low - (top - low) * 0.15;
  const floor = low >= 0 ? Math.max(0, under) : under;
  const span = top - floor || 1;
  const first = points[0]?.at ?? 0;
  const time = (points[points.length - 1]?.at ?? first) - first;
  const y = (value: number) => 16 + (1 - (value - floor) / span) * 82;
  const spots = points.map((point, index) => ({
    x: time > 0 ? ((point.at - first) / time) * 100 : (index / (points.length - 1)) * 100,
    y: y(point.value),
  }));
  const line = spots.map((spot) => `${spot.x.toFixed(2)},${spot.y.toFixed(2)}`).join(" L");
  const last = spots[spots.length - 1] ?? { x: 100, y: 100 };
  return {
    line: `M${line}`,
    area: `M${line} L${last.x.toFixed(2)},100 L0,100 Z`,
    target: y(target),
    last,
  };
}

/**
 * A goal's recent readings as its chart draws them, with the first and last day and the whole told
 * in one line; null while there are fewer than two.
 */
export function useReadings(goal: GoalView) {
  const { t, i18n } = useTranslation();
  const number = useGoalNumber();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const points = useMemo(() => [...goal.recent].reverse(), [goal.recent]);
  const shape = useMemo(() => readingsShape(points, goal.target), [points, goal.target]);
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last || points.length < 2) return null;
  const day = dateFormat(language, { day: "numeric", month: "short" });
  const from = day.format(first.at);
  const to = day.format(last.at);
  return {
    shape,
    from,
    to,
    count: points.length,
    label: t("company.goals.chart", {
      count: points.length,
      from,
      to,
      first: number(first.value),
      last: number(last.value),
      unit: goal.unit,
    }),
  };
}

/** Takes the goals a change answered with, and reads the change log again. */
function useTakeGoals() {
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  return (next: GoalsState) => {
    queryClient.setQueryData(orpc.goals.state.queryKey(), next);
    void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
  };
}

/** The goals and the Bots their page names. */
export function useGoals() {
  const { orpc } = useApi();
  const state = useQuery({ ...orpc.goals.state.queryOptions(), meta: { ownErrorState: true } });
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const goals = state.data?.goals ?? [];
  return {
    state,
    goals,
    bots: bots.data ?? [],
    /** There is work whose place on the board could not be read. */
    unread:
      state.data !== undefined &&
      !state.data.boardRead &&
      goals.some((goal) => goalWork(goal).length > 0),
  };
}

/** Takes a project off its goal; the change log undoes it. */
export function useRemoveProject() {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const take = useTakeGoals();
  const remove = useMutation({
    mutationFn: (id: string) => client.goals.archiveProject({ id }),
    onSuccess: (next) => {
      take(next);
      tell({ text: t("company.goals.removed") });
    },
    onError: () => tell({ tone: "error", text: t("company.goals.removeFailed") }),
  });
  return { pending: remove.isPending, remove: (id: string) => remove.mutate(id) };
}

/**
 * The form of a new goal or a changed one: its name, the number to reach in its unit and the
 * working-folder file its value is read from. `onDone` closes it; `onSaved` gets the goal's id.
 */
export function useGoalForm({
  goal,
  onDone,
  onSaved,
}: {
  goal: GoalView | null;
  onDone: () => void;
  onSaved?: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const { client, tell } = useApi();
  const take = useTakeGoals();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const [title, setTitle] = useState(goal?.title ?? "");
  const [target, setTarget] = useState(goal ? numberText(goal.target, language) : "");
  const [unit, setUnit] = useState(goal?.unit ?? "");
  const [source, setSource] = useState(goal?.sourceFile ?? "");
  const value = numberFrom(target, language);
  const path = source.trim();
  const sourceOk =
    path === "" ||
    (path.length <= 300 &&
      !path.startsWith("/") &&
      !path.includes("\\") &&
      path.split("/").every((part) => part !== "" && part !== "." && part !== ".."));
  const ready = title.trim() !== "" && value !== null && unit.trim() !== "" && sourceOk;

  const done = (next: GoalsState, text: string) => {
    take(next);
    tell({ text });
    onDone();
  };
  const save = useMutation({
    mutationFn: () =>
      client.goals.save({
        ...(goal ? { id: goal.id } : {}),
        title: title.trim(),
        target: value ?? 0,
        unit: unit.trim(),
        sourceFile: path === "" ? null : path,
      }),
    onSuccess: (result) => {
      done(result.state, t("company.goals.sheet.saved"));
      onSaved?.(result.id);
    },
    onError: () => tell({ tone: "error", text: t("company.goals.sheet.saveFailed") }),
  });
  const archive = useMutation({
    mutationFn: (id: string) => client.goals.archive({ id }),
    onSuccess: (next) => done(next, t("company.goals.sheet.archived")),
    onError: () => tell({ tone: "error", text: t("company.goals.sheet.archiveFailed") }),
  });
  return {
    title,
    setTitle,
    target,
    setTarget,
    targetBad: target.trim() !== "" && value === null,
    unit,
    setUnit,
    source,
    setSource,
    sourceBad: !sourceOk,
    ready,
    saving: save.isPending,
    archiving: archive.isPending,
    save: () => {
      if (ready && !save.isPending && !archive.isPending) save.mutate();
    },
    archive: () => {
      if (goal) archive.mutate(goal.id);
    },
  };
}

/** The form that adds a project under a goal, or renames one. */
export function useProjectForm({
  goalId,
  project,
  onDone,
}: {
  goalId: string;
  project: { id: string; title: string } | null;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const take = useTakeGoals();
  const [title, setTitle] = useState(project?.title ?? "");
  const save = useMutation({
    mutationFn: () =>
      client.goals.saveProject({
        ...(project ? { id: project.id } : {}),
        goalId,
        title: title.trim(),
      }),
    onSuccess: (result) => {
      take(result.state);
      tell({ text: t("company.goals.projectSheet.saved") });
      onDone();
    },
    onError: () => tell({ tone: "error", text: t("company.goals.projectSheet.saveFailed") }),
  });
  const ready = title.trim() !== "";
  return {
    title,
    setTitle,
    ready,
    saving: save.isPending,
    save: () => {
      if (ready && !save.isPending) save.mutate();
    },
  };
}
