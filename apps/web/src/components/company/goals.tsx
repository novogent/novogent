import type { Bot } from "@novogent/api/schemas/bots";
import type {
  GoalsState,
  GoalView,
  Measurement,
  ProjectView,
  WorkItem,
} from "@novogent/api/schemas/goals";
import { goalTrend, numberFrom, numberText, type GoalTrend } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, iconButtonVariants } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Ellipsis,
  Folder,
  Pencil,
  Plus,
  Target,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { Sheet } from "@/components/bot-page/sheet";
import { IconDisc } from "@/components/icon-disc";
import { useRosterWords } from "@/components/roster/words";
import { useWide } from "@/components/shell/browser";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/shell/menu";
import { client, orpc } from "@/utils/orpc";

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
function usePercent(): (share: number) => string {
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
type Status = (typeof STATUSES)[number] | "unknown";
const statusOf = (item: WorkItem): Status =>
  item.status !== null && (STATUSES as readonly string[]).includes(item.status)
    ? (item.status as Status)
    : "unknown";

/** The order a goal's tally names its work in: what needs a hand first, what is over last. */
const TALLY: readonly Status[] = [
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

/** The dot before a card's status: green at work, amber when stuck, grey once over, a ring before. */
const STATUS_DOT: Record<Status, string> = {
  triage: "border-[1.5px] border-ink-3",
  todo: "border-[1.5px] border-ink-3",
  ready: "border-[1.5px] border-ink-3",
  scheduled: "border-[1.5px] border-ink-3",
  unknown: "border-[1.5px] border-ink-3",
  running: "bg-success",
  blocked: "bg-warning",
  done: "bg-ink-3",
  archived: "bg-ink-3",
};

const TREND_ICON: Record<GoalTrend, LucideIcon> = {
  up: ArrowUpRight,
  down: ArrowDownRight,
  same: ArrowRight,
};

/** The goal's three numbers: this week, last week and the target, each in its unit. */
export function GoalNumbers({ goal }: { goal: GoalView }) {
  const { t } = useTranslation();
  const number = useGoalNumber();
  const cells = [
    { label: t("company.goals.thisWeek"), value: goal.thisWeek?.value ?? null, strong: true },
    { label: t("company.goals.lastWeek"), value: goal.lastWeek?.value ?? null, strong: false },
    { label: t("company.goals.target"), value: goal.target, strong: false },
  ];
  return (
    <dl className="grid grid-cols-3 gap-3 px-4 py-3">
      {cells.map((cell) => (
        <div key={cell.label} className="min-w-0">
          <dt className="truncate text-footnote text-ink-2">{cell.label}</dt>
          <dd
            className={`truncate tabular-nums ${cell.strong ? "text-title" : "text-body"} ${cell.value === null ? "text-ink-2" : ""}`}
          >
            {cell.value === null ? (
              t("company.goals.notRead")
            ) : (
              <>
                {number(cell.value)}
                <span className="ms-1 text-footnote font-normal text-ink-2">{goal.unit}</span>
              </>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const botOf = (bots: Bot[], id: string | null) =>
  id === null ? undefined : bots.find((bot) => bot.id === id);

/** Every card of a goal: its projects' and its own. */
const workOf = (goal: GoalView): WorkItem[] => [
  ...goal.projects.flatMap((project) => project.work),
  ...goal.work,
];

/** This week's value as a share of the target, or null before a value is read. */
const shareOf = (goal: GoalView): number | null =>
  goal.thisWeek && goal.target > 0 ? goal.thisWeek.value / goal.target : null;

/** The Bots on a goal: the one that read its value, then whoever handed or took its work. */
const ownersOf = (goal: GoalView): string[] => [
  ...new Set(
    [
      goal.thisWeek?.by.kind === "bot" ? goal.thisWeek.by.id : null,
      ...workOf(goal).flatMap((item) => [item.assignee, item.assignedBy]),
    ].filter((id) => id !== null),
  ),
];

/** Up to four of a goal's Bots as overlapping faces, named for a screen reader. */
function Owners({ ids, bots }: { ids: string[]; bots: Bot[] }) {
  const { t } = useTranslation();
  if (ids.length === 0) return null;
  const names = ids.map((id) => botOf(bots, id)?.name ?? id).join(", ");
  return (
    <span
      role="img"
      aria-label={t("company.goals.owners", { names })}
      className="flex shrink-0 ps-1.5"
    >
      {ids.slice(0, 4).map((id) => {
        const bot = botOf(bots, id);
        return (
          <span key={id} className="-ms-1.5 rounded-full bg-elevated ring-2 ring-elevated">
            <BotFace botId={id} size={24} hue={bot ? hueForBot(bot) : undefined} />
          </span>
        );
      })}
    </span>
  );
}

/** Who read the goal's value, when, and from which file; or that nobody has read it yet. */
export function useReadLine(): (goal: GoalView, bots: Bot[]) => string {
  const { t } = useTranslation();
  const words = useRosterWords();
  return (goal, bots) => {
    const read = goal.thisWeek;
    const line = read
      ? read.by.kind === "bot" && read.by.id
        ? t("company.goals.readBy", {
            bot: botOf(bots, read.by.id)?.name ?? read.by.id,
            time: words.time(read.at, Date.now()),
          })
        : words.time(read.at, Date.now())
      : t("company.goals.notRead");
    return [line, goal.sourceFile].filter(Boolean).join(" · ");
  };
}

/** The lime bar of how far a goal has come; `label` names it for a screen reader. */
function Meter({
  share,
  label,
  className,
}: {
  share: number | null;
  label?: string;
  className: string;
}) {
  const width = share === null ? 0 : Math.min(100, Math.max(0, share * 100));
  return (
    <span
      {...(label
        ? {
            role: "meter",
            "aria-label": label,
            "aria-valuemin": 0,
            "aria-valuemax": 100,
            "aria-valuenow": Math.round(width),
          }
        : { "aria-hidden": true })}
      className={cn("block overflow-hidden rounded-full bg-line", className)}
    >
      <span className="block h-full rounded-full bg-highlight" style={{ width: `${width}%` }} />
    </span>
  );
}

/** A card's status as a grey pill with its dot; with `count`, how many of the goal's cards stand there. */
function StatusPill({ status, count }: { status: Status; count?: number }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex h-6 shrink-0 items-center gap-1.25 rounded-full bg-fill-1 px-2.25 text-caption font-medium compact:h-5.5 compact:px-2 compact:text-footnote">
      <span aria-hidden className={cn("size-1.75 shrink-0 rounded-full", STATUS_DOT[status])} />
      {t(`company.goals.status.${status}`)}
      {count === undefined ? null : <span className="text-ink-3 tabular-nums">{count}</span>}
    </span>
  );
}

/** A project's count of cards, with how many are done and stuck. */
function useWorkLine(): (work: WorkItem[]) => string {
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
 * The company's goals as rows: each its name, how far it has come and how it moved, and how many of
 * its cards are stuck. A row opens its goal; in the wide frame `current` marks the open one.
 */
export function GoalList({ goals, current }: { goals: GoalView[]; current: string | null }) {
  const { t } = useTranslation();
  const wide = useWide();
  return (
    <nav
      aria-label={t("company.goals.title")}
      className={cn("card", wide ? "p-1.5" : "overflow-hidden")}
    >
      <ul className={cn("flex flex-col", wide && "gap-0.5")}>
        {goals.map((goal) => (
          <li key={goal.id} className={wide ? undefined : "not-first:separator-t"}>
            <GoalRow goal={goal} current={current === goal.id} wide={wide} />
          </li>
        ))}
      </ul>
    </nav>
  );
}

function GoalRow({ goal, current, wide }: { goal: GoalView; current: boolean; wide: boolean }) {
  const { t } = useTranslation();
  const number = useGoalNumber();
  const percent = usePercent();
  const share = shareOf(goal);
  const trend = goalTrend(goal);
  const TrendIcon = trend ? TREND_ICON[trend] : null;
  const stuck = workOf(goal).filter((item) => item.status === "blocked").length;
  const value = goal.thisWeek?.value ?? null;
  const target = `${number(goal.target)} ${goal.unit}`;
  return (
    <Link
      to="/company/goals"
      search={{ goal: goal.id }}
      replace={wide}
      data-goal={goal.id}
      aria-current={current ? "true" : undefined}
      data-current={current || undefined}
      className={cn(
        "flex flex-col transition-colors focus-visible:-outline-offset-2 active:bg-fill-1",
        wide
          ? "rounded-2xl px-3.5 pt-3 pb-3.25 hover:bg-fill-1 data-current:bg-fill-1"
          : "px-4 pt-3.5 pb-3.75",
      )}
    >
      <span className="flex items-baseline gap-2.5">
        <span className="min-w-0 flex-1 truncate text-subhead font-medium compact:text-body">
          {goal.title}
        </span>
        {share === null ? null : (
          <span className="shrink-0 font-heading text-body tabular-nums compact:text-title">
            {percent(share)}
          </span>
        )}
        {wide ? null : (
          <ChevronRight
            aria-hidden
            className="size-4.5 shrink-0 self-center text-ink-3 rtl:-scale-x-100"
          />
        )}
      </span>
      <Meter share={share} className={cn("h-1.5", wide ? "mt-2" : "me-7 mt-2.5")} />
      <span className={cn("mt-2 flex items-center gap-1.5", !wide && "me-7")}>
        {TrendIcon ? (
          <TrendIcon aria-hidden className="size-3.5 shrink-0 text-ink-2" strokeWidth={2} />
        ) : null}
        <span className="min-w-0 flex-1 truncate text-caption text-ink-3 tabular-nums compact:text-footnote">
          {value === null
            ? `${t("company.goals.notRead")} · ${target}`
            : `${number(value)} / ${target}`}
        </span>
        {stuck > 0 ? (
          <span className="inline-flex shrink-0 items-center gap-1.25 text-caption text-ink-2 compact:text-footnote">
            <span aria-hidden className="size-1.75 rounded-full bg-warning" />
            {t("company.goals.blockedCount", { count: stuck })}
          </span>
        ) : null}
        {trend ? <span className="sr-only">{t(`company.goals.trend.${trend}`)}</span> : null}
      </span>
    </Link>
  );
}

interface GoalDetailProps {
  goal: GoalView;
  state: GoalsState;
  bots: Bot[];
  onEdit: () => void;
  onProject: (project: { id: string; title: string } | null) => void;
}

/**
 * One goal open: how far it has come against its target with the week's change and its recent
 * readings, then its projects with the cards Bots handed each other for them, the cards for the
 * goal itself and adding a project. In the wide frame the goal's name and Edit head the figures; on
 * a phone the page's title names the goal and Edit sits in its bar. Every person edits goals.
 */
export function GoalDetail({ goal, state, bots, onEdit, onProject }: GoalDetailProps) {
  const { t } = useTranslation();
  const wide = useWide();
  const queryClient = useQueryClient();
  const titleId = useId();
  const remove = useMutation({
    mutationFn: (id: string) => client.goals.archiveProject({ id }),
    onSuccess: (next) => {
      queryClient.setQueryData(orpc.goals.state.queryKey(), next);
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
      toast(t("company.goals.removed"));
    },
    onError: () => toast.error(t("company.goals.removeFailed")),
  });
  return (
    <section
      id={`goal-${goal.id}`}
      {...(wide ? { "aria-labelledby": titleId } : { "aria-label": goal.title })}
      className="flex min-w-0 flex-col"
    >
      <Figures goal={goal} bots={bots} wide={wide} titleId={titleId} onEdit={onEdit} />
      <Plan
        goal={goal}
        state={state}
        bots={bots}
        wide={wide}
        onProject={onProject}
        removing={remove.isPending}
        onRemove={(id) => remove.mutate(id)}
      />
    </section>
  );
}

/** The goal's card of figures: this week's value against the target, its share, change and readings. */
function Figures({
  goal,
  bots,
  wide,
  titleId,
  onEdit,
}: {
  goal: GoalView;
  bots: Bot[];
  wide: boolean;
  titleId: string;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const number = useGoalNumber();
  const percent = usePercent();
  const readLine = useReadLine();
  const share = shareOf(goal);
  const value = goal.thisWeek?.value ?? null;
  const label = "text-caption text-ink-3 compact:text-footnote";
  return (
    <div className="@container card px-4.5 pt-4.5 pb-4 compact:px-6 compact:pt-5.5 compact:pb-5.5">
      {wide ? (
        <div className="mb-5">
          <div className="flex items-center gap-3">
            <h2 id={titleId} className="min-w-0 flex-1 truncate font-heading text-headline">
              {goal.title}
            </h2>
            <Owners ids={ownersOf(goal)} bots={bots} />
            <Button
              size="sm"
              data-action="edit-goal"
              icon={<Pencil aria-hidden />}
              onClick={onEdit}
            >
              {t("company.goals.edit")}
              <span className="sr-only"> {goal.title}</span>
            </Button>
          </div>
          <p className={cn("mt-0.5 truncate", label)}>{readLine(goal, bots)}</p>
        </div>
      ) : null}
      <div
        className={cn(
          "grid gap-x-7 gap-y-4",
          goal.recent.length >= 2 && "@xl:grid-cols-[minmax(0,1fr)_16rem]",
        )}
      >
        <div className="flex min-w-0 flex-col">
          <div className="flex items-end gap-4">
            <div className="min-w-0 flex-1">
              <p className={label}>{t("company.goals.thisWeek")}</p>
              <p className="mt-0.5 flex min-w-0 items-baseline gap-1.5">
                <span
                  data-goal-value
                  className={cn(
                    "truncate font-heading tabular-nums",
                    value === null ? "text-title text-ink-3" : "text-large compact:text-figure",
                  )}
                >
                  {value === null ? t("company.goals.notRead") : number(value)}
                </span>
                {value === null ? null : (
                  <span className="truncate font-heading text-body text-ink-3 compact:text-title">
                    {goal.unit}
                  </span>
                )}
              </p>
            </div>
            <div className="max-w-1/2 shrink-0 text-end">
              <p className={label}>{t("company.goals.target")}</p>
              <p className="mt-0.5 truncate font-heading text-title text-ink-2 tabular-nums compact:text-headline">
                {number(goal.target)} {goal.unit}
              </p>
            </div>
          </div>
          <Meter
            share={share}
            label={
              share === null
                ? undefined
                : t("company.goals.meter", { goal: goal.title, percent: percent(share) })
            }
            className="mt-3 h-2.5"
          />
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            {share === null ? null : (
              <p className="flex items-baseline gap-1.5">
                <span className="font-heading text-body tabular-nums compact:text-title">
                  {percent(share)}
                </span>
                <span className="text-footnote text-ink-2 compact:text-subhead">
                  {t("company.goals.reached")}
                </span>
              </p>
            )}
            <Change goal={goal} />
          </div>
        </div>
        <Readings goal={goal} />
      </div>
    </div>
  );
}

/** How the value moved since last week, as a pill beside last week's value. */
function Change({ goal }: { goal: GoalView }) {
  const { t } = useTranslation();
  const number = useGoalNumber();
  const trend = goalTrend(goal);
  if (!trend || !goal.thisWeek || !goal.lastWeek) return null;
  const Icon = TREND_ICON[trend];
  const moved = Math.abs(goal.thisWeek.value - goal.lastWeek.value);
  return (
    <p className="flex min-w-0 items-center gap-2 @xl:ms-auto">
      <span
        data-trend={trend}
        className="inline-flex h-6 shrink-0 items-center gap-0.75 rounded-full bg-fill-1 ps-1.75 pe-2.25 text-caption font-medium tabular-nums compact:text-footnote"
      >
        <Icon aria-hidden className="size-3.5 text-ink-2" strokeWidth={2.2} />
        <span className="sr-only">{t("company.goals.changeLabel")} </span>
        {t(`company.goals.change.${trend}`, { value: number(moved) })}
      </span>
      <span className="truncate text-footnote text-ink-3 compact:text-subhead">
        {t("company.goals.lastWeekValue", { value: number(goal.lastWeek.value) })}
      </span>
    </p>
  );
}

/**
 * Where a goal's readings fall on a 100 by 100 field, oldest first, spaced by when they were read:
 * the value axis runs from a little under the lowest reading to the target or the highest reading,
 * so the climb shows and the target's line stays inside, with room above it for its label.
 */
function readingsShape(points: Measurement[], target: number) {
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

/** The goal's recent readings as a line under the target's dashed line, when there are two or more. */
function Readings({ goal }: { goal: GoalView }) {
  const { t, i18n } = useTranslation();
  const number = useGoalNumber();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const points = useMemo(() => [...goal.recent].reverse(), [goal.recent]);
  const shape = useMemo(() => readingsShape(points, goal.target), [points, goal.target]);
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last || points.length < 2) return null;
  const day = new Intl.DateTimeFormat(language, { day: "numeric", month: "short" });
  const label = "text-caption text-ink-3 compact:text-footnote";
  return (
    <figure className="flex min-w-0 flex-col border-t border-line pt-4 @xl:border-t-0 @xl:border-s @xl:pt-0 @xl:ps-6">
      <figcaption className="flex items-baseline gap-2">
        <span className="flex-1 text-caption font-medium text-ink-2 compact:text-footnote">
          {t("company.goals.readings")}
        </span>
        <span className={label}>{t("company.goals.readingCount", { count: points.length })}</span>
      </figcaption>
      <div
        role="img"
        aria-label={t("company.goals.chart", {
          count: points.length,
          from: day.format(first.at),
          to: day.format(last.at),
          first: number(first.value),
          last: number(last.value),
          unit: goal.unit,
        })}
        className="relative mt-2.5 h-24"
      >
        <svg
          aria-hidden
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
        >
          <path d={shape.area} className="fill-fill-1" />
          <line
            x1="0"
            x2="100"
            y1={shape.target}
            y2={shape.target}
            vectorEffect="non-scaling-stroke"
            strokeDasharray="3 4"
            className="stroke-ink-3"
          />
          <path
            d={shape.line}
            fill="none"
            vectorEffect="non-scaling-stroke"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            className="stroke-ink"
          />
        </svg>
        <span
          aria-hidden
          className={cn("absolute end-0 -translate-y-full pb-0.5", label)}
          style={{ top: `${shape.target}%` }}
        >
          {t("company.goals.target")}
        </span>
        <span
          aria-hidden
          className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink ring-2 ring-elevated"
          style={{ left: `${shape.last.x}%`, top: `${shape.last.y}%` }}
        />
      </div>
      <p aria-hidden className={cn("mt-1.5 flex justify-between gap-3", label)}>
        <span>{day.format(first.at)}</span>
        <span>{day.format(last.at)}</span>
      </p>
    </figure>
  );
}

/** A project's "…": rename it, or remove it (the change log undoes that). */
function ProjectMenu({
  project,
  removing,
  onRename,
  onRemove,
}: {
  project: ProjectView;
  removing: boolean;
  onRename: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const label = t("company.goals.projectMenu", { project: project.title });
  return (
    <Menu>
      <MenuTrigger
        data-action="project-menu"
        aria-label={label}
        title={label}
        className={cn(iconButtonVariants({ size: "lg" }), "text-ink-2 compact:size-8")}
      >
        <Ellipsis aria-hidden strokeWidth={2.4} />
      </MenuTrigger>
      <MenuContent align="end" className="min-w-48">
        <MenuItem data-action="rename-project" icon={<Pencil aria-hidden />} onClick={onRename}>
          {t("company.goals.rename")}
        </MenuItem>
        <MenuItem
          data-action="remove-project"
          danger
          disabled={removing}
          icon={<Trash2 aria-hidden />}
          onClick={onRemove}
        >
          {t("company.goals.remove")}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

/**
 * The work toward a goal: its projects as cards of the cards Bots handed each other for them, the
 * cards for the goal itself, and a row that adds a project. A tally beside the heading counts the
 * goal's cards by where they stand on the board.
 */
function Plan({
  goal,
  state,
  bots,
  wide,
  onProject,
  removing,
  onRemove,
}: {
  goal: GoalView;
  state: GoalsState;
  bots: Bot[];
  wide: boolean;
  onProject: (project: { id: string; title: string } | null) => void;
  removing: boolean;
  onRemove: (id: string) => void;
}) {
  const { t } = useTranslation();
  const headingId = useId();
  const work = workOf(goal);
  const tally = state.boardRead
    ? TALLY.map((status) => ({
        status,
        count: work.filter((item) => statusOf(item) === status).length,
      })).filter((each) => each.count > 0)
    : [];
  const Heading = wide ? "h3" : "h2";
  const level = wide ? "h4" : "h3";
  return (
    <section aria-labelledby={headingId} className="mt-6 flex flex-col">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-2 px-1 pb-2.5">
        <Heading id={headingId} className="font-heading text-title">
          {t("company.goals.projects")}
        </Heading>
        <span className="min-w-0 flex-1 text-footnote text-ink-3 compact:text-subhead">
          {t("company.goals.projectCount", { count: goal.projects.length })} ·{" "}
          {t("company.goals.tasks", { count: work.length })}
        </span>
        {tally.length > 0 ? (
          <ul className={cn("flex flex-wrap gap-1.5", !wide && "basis-full")}>
            {tally.map((each) => (
              <li key={each.status}>
                <StatusPill status={each.status} count={each.count} />
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="flex flex-col gap-2.5">
        {goal.projects.length === 0 ? (
          <p className="px-1 pb-1 text-footnote text-pretty text-ink-2 compact:text-subhead">
            {t("company.goals.noProjects")}
          </p>
        ) : null}
        {goal.projects.map((project) => (
          <WorkGroup
            key={project.id}
            id={`project-${project.id}`}
            icon={Folder}
            title={project.title}
            work={project.work}
            heading={level}
            bots={bots}
            boardRead={state.boardRead}
            menu={
              <ProjectMenu
                project={project}
                removing={removing}
                onRename={() => onProject({ id: project.id, title: project.title })}
                onRemove={() => onRemove(project.id)}
              />
            }
          />
        ))}
        {goal.work.length > 0 ? (
          <WorkGroup
            icon={Target}
            title={t("company.goals.goalWork")}
            work={goal.work}
            heading={level}
            bots={bots}
            boardRead={state.boardRead}
          />
        ) : null}
        <button
          type="button"
          data-action="add-project"
          onClick={() => onProject(null)}
          className="flex min-h-15 w-full items-center gap-3 rounded-3xl py-2.5 ps-3 pe-4.5 text-start ring-[1.5px] ring-line transition-colors ring-inset hover:bg-elevated focus-visible:-outline-offset-2"
        >
          <span
            aria-hidden
            className="grid size-9 shrink-0 place-items-center rounded-full bg-elevated"
          >
            <Plus className="size-4.5" strokeWidth={2} />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-subhead font-medium compact:text-body">
              {t("company.goals.addProject")}
              <span className="sr-only"> {goal.title}</span>
            </span>
            <span className="text-caption text-pretty text-ink-3 compact:text-footnote">
              {t("company.goals.projectHint")}
            </span>
          </span>
        </button>
      </div>
    </section>
  );
}

/** A card of handed-over work under its heading: a project's, or the goal's own. */
function WorkGroup({
  id,
  icon,
  title,
  work,
  heading: Heading,
  bots,
  boardRead,
  menu,
}: {
  id?: string;
  icon: LucideIcon;
  title: string;
  work: WorkItem[];
  heading: "h3" | "h4";
  bots: Bot[];
  boardRead: boolean;
  menu?: ReactNode;
}) {
  const workLine = useWorkLine();
  const titleId = useId();
  return (
    <section id={id} aria-labelledby={titleId} className="@container card overflow-hidden">
      <div
        className={cn(
          "flex min-h-15 items-center gap-3 py-2.5 ps-3.5",
          menu ? "pe-1 compact:pe-2.5" : "pe-4",
        )}
      >
        <IconDisc icon={icon} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Heading id={titleId} className="truncate text-subhead font-semibold compact:text-body">
            {title}
          </Heading>
          <span className="truncate text-caption text-ink-3 compact:text-footnote">
            {workLine(work)}
          </span>
        </div>
        {menu}
      </div>
      {work.length > 0 ? (
        <ul>
          {work.map((item) => (
            <WorkRow key={item.cardId} item={item} bots={bots} boardRead={boardRead} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** One card handed over for the goal: what it is, whose it is, and where it stands on the board. */
function WorkRow({ item, bots, boardRead }: { item: WorkItem; bots: Bot[]; boardRead: boolean }) {
  const { t } = useTranslation();
  const bot = botOf(bots, item.assignee);
  const from = botOf(bots, item.assignedBy)?.name ?? item.assignedBy;
  return (
    <li
      id={`work-${item.cardId}`}
      data-status={item.status ?? undefined}
      className="flex min-h-14 items-center gap-2.5 py-2 ps-4 pe-3.5 hairline-t @lg:min-h-12 @lg:gap-3 @lg:ps-5 @lg:pe-4"
    >
      <BotFace botId={item.assignee} size={26} hue={bot ? hueForBot(bot) : undefined} />
      <span className="flex min-w-0 flex-1 flex-col @lg:flex-row @lg:items-center @lg:gap-3">
        <span className="truncate text-subhead compact:text-body @lg:flex-1">{item.title}</span>
        <span className="truncate text-caption text-ink-3 compact:text-footnote @lg:w-40 @lg:shrink-0">
          {t("company.goals.handedBy", { to: bot?.name ?? item.assignee, from })}
        </span>
      </span>
      {boardRead ? (
        <span className="flex shrink-0 @lg:w-26 @lg:justify-end">
          <StatusPill status={statusOf(item)} />
        </span>
      ) : null}
    </li>
  );
}

/**
 * Sets a new goal or changes one: its name, the number to reach in its unit, and the working-folder
 * file its value is read from. Archiving keeps its values and work, and the change log undoes it.
 */
export function GoalSheet({
  open,
  onOpenChange,
  goal,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal: GoalView | null;
  /** Called with the saved goal's id, so a new goal can open. */
  onSaved?: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const queryClient = useQueryClient();
  const formId = useId();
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

  const done = (next: GoalsState, message: string) => {
    queryClient.setQueryData(orpc.goals.state.queryKey(), next);
    void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
    toast(message);
    onOpenChange(false);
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
    onError: () => toast.error(t("company.goals.sheet.saveFailed")),
  });
  const archive = useMutation({
    mutationFn: (id: string) => client.goals.archive({ id }),
    onSuccess: (next) => done(next, t("company.goals.sheet.archived")),
    onError: () => toast.error(t("company.goals.sheet.archiveFailed")),
  });
  const busy = save.isPending || archive.isPending;

  const onSave = (event: FormEvent) => {
    event.preventDefault();
    if (ready && !busy) save.mutate();
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={goal ? t("company.goals.sheet.editTitle") : t("company.goals.sheet.newTitle")}
      description={t("company.goals.sheet.explain")}
      footer={
        <div className="space-y-2">
          <Button
            variant="primary"
            size="lg"
            type="submit"
            form={formId}
            disabled={!ready || archive.isPending}
            busy={save.isPending}
          >
            {save.isPending ? t("company.goals.sheet.saving") : t("company.goals.sheet.save")}
          </Button>
          {goal ? (
            <Button
              variant="quietDanger"
              size="lg"
              disabled={save.isPending}
              busy={archive.isPending}
              onClick={() => archive.mutate(goal.id)}
            >
              {t("company.goals.sheet.archive")}
            </Button>
          ) : null}
        </div>
      }
    >
      <form id={formId} onSubmit={onSave} className="space-y-5">
        <Field label={t("company.goals.sheet.name")} hint={t("company.goals.sheet.nameHint")}>
          {({ id, describedBy }) => (
            <Input
              id={id}
              name="title"
              autoComplete="off"
              maxLength={200}
              value={title}
              aria-describedby={describedBy}
              onChange={(event) => setTitle(event.target.value)}
            />
          )}
        </Field>
        <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
          <Field
            label={t("company.goals.sheet.target")}
            error={target.trim() && value === null ? t("company.goals.sheet.targetInvalid") : null}
          >
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                name="target"
                inputMode="decimal"
                autoComplete="off"
                value={target}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                onChange={(event) => setTarget(event.target.value)}
                className="tabular-nums"
              />
            )}
          </Field>
          <Field label={t("company.goals.sheet.unit")} hint={t("company.goals.sheet.unitHint")}>
            {({ id, describedBy }) => (
              <Input
                id={id}
                name="unit"
                autoComplete="off"
                maxLength={40}
                value={unit}
                aria-describedby={describedBy}
                onChange={(event) => setUnit(event.target.value)}
              />
            )}
          </Field>
        </div>
        <Field
          label={t("company.goals.sheet.source")}
          hint={t("company.goals.sheet.sourceHint")}
          error={sourceOk ? null : t("company.goals.sheet.sourceInvalid")}
        >
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              name="source"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              value={source}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) => setSource(event.target.value)}
              className="font-mono"
            />
          )}
        </Field>
      </form>
    </Sheet>
  );
}

/** Adds a project under a goal, or renames one. */
export function ProjectSheet({
  open,
  onOpenChange,
  goal,
  project,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal: Pick<GoalView, "id" | "title">;
  project: { id: string; title: string } | null;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const formId = useId();
  const [title, setTitle] = useState(project?.title ?? "");
  const save = useMutation({
    mutationFn: () =>
      client.goals.saveProject({
        ...(project ? { id: project.id } : {}),
        goalId: goal.id,
        title: title.trim(),
      }),
    onSuccess: (result) => {
      queryClient.setQueryData(orpc.goals.state.queryKey(), result.state);
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
      toast(t("company.goals.projectSheet.saved"));
      onOpenChange(false);
    },
    onError: () => toast.error(t("company.goals.projectSheet.saveFailed")),
  });
  const ready = title.trim() !== "";
  const onSave = (event: FormEvent) => {
    event.preventDefault();
    if (ready && !save.isPending) save.mutate();
  };
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={
        project
          ? t("company.goals.projectSheet.editTitle")
          : t("company.goals.projectSheet.newTitle")
      }
      description={t("company.goals.projectSheet.explain", { goal: goal.title })}
      footer={
        <Button
          variant="primary"
          size="lg"
          type="submit"
          form={formId}
          disabled={!ready}
          busy={save.isPending}
        >
          {t("company.goals.projectSheet.save")}
        </Button>
      }
    >
      <form id={formId} onSubmit={onSave}>
        <Field label={t("company.goals.projectSheet.name")}>
          {({ id, describedBy }) => (
            <Input
              id={id}
              name="project"
              autoComplete="off"
              maxLength={200}
              value={title}
              aria-describedby={describedBy}
              onChange={(event) => setTitle(event.target.value)}
            />
          )}
        </Field>
      </form>
    </Sheet>
  );
}
