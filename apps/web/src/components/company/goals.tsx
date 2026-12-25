import type { Bot } from "@novogent/api/schemas/bots";
import type { GoalsState, GoalView, ProjectView, WorkItem } from "@novogent/api/schemas/goals";
import { countsUp, dayKey, goalTrend, type GoalTrend } from "@novogent/core";
import {
  goalOwners,
  goalShare,
  goalWork,
  newestNumber,
  useGoalForm,
  useGoalNumber,
  useGoalWords,
  usePercent,
  useProjectForm,
  useReadings,
  useReadLine,
  useRemoveProject,
  useWorkLine,
  workStatus,
  workTally,
  type WorkStatus,
  useSayBot,
} from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, iconButtonVariants } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { cn } from "@novogent/ui/lib/utils";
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
import { useId, useState, type FormEvent, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { Sheet } from "@/components/bot-page/sheet";
import { GoalStateMark } from "@/components/company/goal-state";
import { GoalStateLine, GoalStateSheet } from "@/components/company/goal-state-sheet";
import { ProjectCost } from "@/components/company/work-cost";
import { DateField } from "@/components/date-field";
import { FaceRow } from "@/components/group/faces";
import { IconDisc } from "@/components/icon-disc";
import { useWide } from "@/components/shell/browser";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/shell/menu";

/** The dot before a card's status: green at work, amber when stuck, grey once over, a ring before. */
const STATUS_DOT: Record<WorkStatus, string> = {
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

/** What a goal's sheet offers for which way is better, "not said yet" first. */
const KINDS = ["none", "atLeast", "atMost", "between", "yesNo"] as const;

const TREND_ICON: Record<GoalTrend, LucideIcon> = {
  up: ArrowUpRight,
  down: ArrowDownRight,
  same: ArrowRight,
};

/** The goal's three numbers, this week, last week and what is good, with its state under them. */
export function GoalNumbers({ goal }: { goal: GoalView }) {
  const { t } = useTranslation();
  const words = useGoalWords();
  const value = (read: GoalView["thisWeek"]) => (read ? words.value(goal, read.value) : null);
  const cells = [
    { label: t("company.goals.thisWeek"), text: value(goal.thisWeek), strong: true },
    { label: t("company.goals.lastWeek"), text: value(goal.lastWeek), strong: false },
    { label: t("company.goals.target"), text: words.good(goal), strong: false },
  ];
  return (
    <>
      <dl className="grid grid-cols-3 gap-3 px-4 py-3">
        {cells.map((cell) => (
          <div key={cell.label} className="min-w-0">
            <dt className="truncate text-footnote text-ink-2">{cell.label}</dt>
            <dd
              className={cn(
                "break-words tabular-nums",
                cell.strong ? "text-title" : "text-body",
                cell.text === null && "text-ink-2",
              )}
            >
              {cell.text ?? t("company.goals.notRead")}
            </dd>
          </div>
        ))}
      </dl>
      {goal.standing ? (
        <span className="block px-4 pb-3.5">
          <GoalStateMark standing={goal.standing} pill />
        </span>
      ) : null}
    </>
  );
}

const botOf = (bots: Bot[], id: string | null) =>
  id === null ? undefined : bots.find((bot) => bot.id === id);

/** Up to four of a goal's Bots side by side, named for a screen reader. */
function Owners({ ids, bots }: { ids: string[]; bots: Bot[] }) {
  const { t, i18n } = useTranslation();
  const sayBot = useSayBot();
  if (ids.length === 0) return null;
  const names = joinList(
    ids.map((id) => sayBot(botOf(bots, id)?.name, id)),
    i18n.language,
  );
  return (
    <span role="img" aria-label={t("company.goals.owners", { names })} className="flex shrink-0">
      <FaceRow
        size={24}
        faces={ids.slice(0, 4).map((id) => {
          const bot = botOf(bots, id);
          return { id, hue: bot ? hueForBot(bot) : undefined };
        })}
      />
    </span>
  );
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
function StatusPill({ status, count }: { status: WorkStatus; count?: number }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex h-6 shrink-0 items-center gap-1.25 rounded-full bg-fill-1 px-2.25 text-caption font-medium compact:h-5.5 compact:px-2 compact:text-footnote">
      <span aria-hidden className={cn("size-1.75 shrink-0 rounded-full", STATUS_DOT[status])} />
      {t(`company.goals.status.${status}`)}
      {count === undefined ? null : <span className="text-ink-3 tabular-nums">{count}</span>}
    </span>
  );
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
  const words = useGoalWords();
  const percent = usePercent();
  const share = goalShare(goal);
  const trend = goalTrend(goal);
  const TrendIcon = trend ? TREND_ICON[trend] : null;
  const stuck = goalWork(goal).filter((item) => item.status === "blocked").length;
  const newest = newestNumber(goal);
  const target = words.good(goal);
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
          <ChevronRight aria-hidden className="size-4.5 shrink-0 self-center text-ink-3" />
        )}
      </span>
      {countsUp(goal) ? (
        <Meter share={share} className={cn("h-1.5", wide ? "mt-2" : "me-7 mt-2.5")} />
      ) : null}
      <span className={cn("mt-2 flex items-center gap-1.5", !wide && "me-7")}>
        {TrendIcon ? (
          <TrendIcon aria-hidden className="size-3.5 shrink-0 text-ink-2" strokeWidth={2} />
        ) : null}
        <span className="min-w-0 flex-1 truncate text-caption text-ink-3 tabular-nums compact:text-footnote">
          {newest === null
            ? `${t("company.goals.notRead")} · ${target}`
            : goal.kind === null
              ? `${number(newest.value)} / ${target}`
              : `${words.value(goal, newest.value)} · ${target}`}
        </span>
        {goal.standing ? <GoalStateMark standing={goal.standing} /> : null}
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
  const wide = useWide();
  const titleId = useId();
  const [marking, setMarking] = useState(false);
  const { pending, remove } = useRemoveProject();
  return (
    <section
      id={`goal-${goal.id}`}
      {...(wide ? { "aria-labelledby": titleId } : { "aria-label": goal.title })}
      className="flex min-w-0 flex-col"
    >
      <Figures
        goal={goal}
        bots={bots}
        wide={wide}
        titleId={titleId}
        onEdit={onEdit}
        onMark={() => setMarking(true)}
      />
      {marking ? <GoalStateSheet goal={goal} open onOpenChange={setMarking} /> : null}
      <Plan
        goal={goal}
        state={state}
        bots={bots}
        wide={wide}
        onProject={onProject}
        removing={pending}
        onRemove={remove}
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
  onMark,
}: {
  goal: GoalView;
  bots: Bot[];
  wide: boolean;
  titleId: string;
  onEdit: () => void;
  onMark: () => void;
}) {
  const { t } = useTranslation();
  const number = useGoalNumber();
  const words = useGoalWords();
  const percent = usePercent();
  const readLine = useReadLine();
  const share = goalShare(goal);
  const newest = newestNumber(goal);
  const value = newest?.value ?? null;
  const yesNo = goal.kind === "yesNo";
  const label = "text-caption text-ink-3 compact:text-footnote";
  return (
    <div className="@container card px-4.5 pt-4.5 pb-4 compact:px-6 compact:pt-5.5 compact:pb-5.5">
      {wide ? (
        <div className="mb-5">
          <div className="flex items-center gap-3">
            <h2 id={titleId} className="min-w-0 flex-1 truncate font-heading text-headline">
              {goal.title}
            </h2>
            <Owners ids={goalOwners(goal)} bots={bots} />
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
          goal.recent.length >= 2 && !yesNo && "@xl:grid-cols-[minmax(0,1fr)_16rem]",
        )}
      >
        <div className="flex min-w-0 flex-col">
          <div className="flex items-end gap-4">
            <div className="min-w-0 flex-1">
              <p className={label}>
                {t(newest && !newest.week ? "company.goals.latest" : "company.goals.thisWeek")}
              </p>
              <p className="mt-0.5 flex min-w-0 items-baseline gap-1.5">
                <span
                  data-goal-value
                  className={cn(
                    "truncate font-heading tabular-nums",
                    value === null ? "text-title text-ink-3" : "text-large compact:text-figure",
                  )}
                >
                  {value === null
                    ? t("company.goals.notRead")
                    : yesNo
                      ? words.value(goal, value)
                      : number(value)}
                </span>
                {value === null || yesNo ? null : (
                  <span className="truncate font-heading text-body text-ink-3 compact:text-title">
                    {goal.unit}
                  </span>
                )}
              </p>
            </div>
            <div className="max-w-1/2 shrink-0 text-end">
              <p className={label}>{t("company.goals.target")}</p>
              <p
                data-goal-good
                className="mt-0.5 font-heading text-title text-pretty break-words text-ink-2 tabular-nums compact:text-headline"
              >
                {words.good(goal)}
              </p>
              {goal.dueDay ? <p className={label}>{words.due(goal)}</p> : null}
            </div>
          </div>
          {countsUp(goal) ? (
            <Meter
              share={share}
              label={
                share === null
                  ? undefined
                  : t("company.goals.meter", { goal: goal.title, percent: percent(share) })
              }
              className="mt-3 h-2.5"
            />
          ) : null}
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
            {yesNo ? null : <Change goal={goal} />}
          </div>
        </div>
        <Readings goal={goal} />
      </div>
      <GoalStateLine goal={goal} onMark={onMark} onEdit={onEdit} />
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

/** The goal's recent readings as a line under the target's dashed line, when there are two or more. */
function Readings({ goal }: { goal: GoalView }) {
  const { t } = useTranslation();
  const readings = useReadings(goal);
  if (!readings) return null;
  const { shape } = readings;
  const label = "text-caption text-ink-3 compact:text-footnote";
  return (
    <figure className="flex min-w-0 flex-col border-t border-line pt-4 @xl:border-t-0 @xl:border-s @xl:pt-0 @xl:ps-6">
      <figcaption className="flex items-baseline gap-2">
        <span className="flex-1 text-caption font-medium text-ink-2 compact:text-footnote">
          {t("company.goals.readings")}
        </span>
        <span className={label}>{t("company.goals.readingCount", { count: readings.count })}</span>
      </figcaption>
      <div role="img" aria-label={readings.label} className="relative mt-2.5 h-24">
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
          {shape.upper === null ? null : (
            <line
              x1="0"
              x2="100"
              y1={shape.upper}
              y2={shape.upper}
              vectorEffect="non-scaling-stroke"
              strokeDasharray="3 4"
              className="stroke-ink-3"
            />
          )}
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
      <p aria-hidden dir="ltr" className={cn("mt-1.5 flex justify-between gap-3", label)}>
        <span>{readings.from}</span>
        <span>{readings.to}</span>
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
  const work = goalWork(goal);
  const tally = state.boardRead ? workTally(work) : [];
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
            cost={project.work.length > 0 ? <ProjectCost id={project.id} /> : null}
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
  cost,
  heading: Heading,
  bots,
  boardRead,
  menu,
}: {
  id?: string;
  icon: LucideIcon;
  title: string;
  work: WorkItem[];
  /** What the work cost, after its count. */
  cost?: ReactNode;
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
            {cost}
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
  const to = bot?.name ?? item.assignee;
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
          {from ? t("company.goals.handedBy", { to, from }) : to}
        </span>
      </span>
      {boardRead ? (
        <span className="flex shrink-0 @lg:w-26 @lg:justify-end">
          <StatusPill status={workStatus(item)} />
        </span>
      ) : null}
    </li>
  );
}

/**
 * Sets a new goal or changes one: its name, which way is better, the number to reach in its unit,
 * the working-folder file its value is read from, how often it comes and the last day. What good
 * means is read back before saving. Archiving keeps its values and work, and the change log undoes it.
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
  const { t } = useTranslation();
  const words = useGoalWords();
  const formId = useId();
  const dueId = useId();
  const form = useGoalForm({ goal, onDone: () => onOpenChange(false), onSaved });
  const range = form.kind === "between";

  const onSave = (event: FormEvent) => {
    event.preventDefault();
    form.save();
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
            disabled={!form.ready || form.archiving}
            busy={form.saving}
          >
            {form.saving ? t("company.goals.sheet.saving") : t("company.goals.sheet.save")}
          </Button>
          {goal ? (
            <Button
              variant="quietDanger"
              size="lg"
              disabled={form.saving}
              busy={form.archiving}
              onClick={form.archive}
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
              value={form.title}
              aria-describedby={describedBy}
              onChange={(event) => form.setTitle(event.target.value)}
            />
          )}
        </Field>
        <Field label={t("company.goals.sheet.kind")} hint={t("company.goals.sheet.kindHint")}>
          {({ id, describedBy }) => (
            <Select
              id={id}
              data-action="goal-kind"
              aria-describedby={describedBy}
              value={form.kind ?? "none"}
              options={KINDS.map((value) => ({
                value,
                label: t(`company.goals.sheet.kinds.${value}`),
              }))}
              onValueChange={(value) => form.setKind(value === "none" ? null : value)}
            />
          )}
        </Field>
        {form.kind === "yesNo" ? null : (
          <div
            className={cn(
              "grid gap-3",
              range ? "grid-cols-2" : "grid-cols-[minmax(0,3fr)_minmax(0,2fr)]",
            )}
          >
            <Field
              label={t(range ? "company.goals.sheet.from" : "company.goals.sheet.target")}
              error={form.targetBad ? t("company.goals.sheet.targetInvalid") : null}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  name="target"
                  inputMode="decimal"
                  autoComplete="off"
                  value={form.target}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  onChange={(event) => form.setTarget(event.target.value)}
                  className="tabular-nums"
                />
              )}
            </Field>
            {range ? (
              <Field
                label={t("company.goals.sheet.to")}
                error={form.upperBad ? t("company.goals.sheet.toInvalid") : null}
              >
                {({ id, describedBy, invalid }) => (
                  <Input
                    id={id}
                    name="targetTo"
                    inputMode="decimal"
                    autoComplete="off"
                    value={form.upper}
                    aria-describedby={describedBy}
                    aria-invalid={invalid || undefined}
                    onChange={(event) => form.setUpper(event.target.value)}
                    className="tabular-nums"
                  />
                )}
              </Field>
            ) : null}
            <Field
              label={t("company.goals.sheet.unit")}
              hint={t("company.goals.sheet.unitHint")}
              className={range ? "col-span-2" : undefined}
            >
              {({ id, describedBy }) => (
                <Input
                  id={id}
                  name="unit"
                  autoComplete="off"
                  maxLength={40}
                  value={form.unit}
                  aria-describedby={describedBy}
                  onChange={(event) => form.setUnit(event.target.value)}
                />
              )}
            </Field>
          </div>
        )}
        <Field
          label={t("company.goals.sheet.source")}
          hint={t("company.goals.sheet.sourceHint")}
          error={form.sourceBad ? t("company.goals.sheet.sourceInvalid") : null}
        >
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              name="source"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              value={form.source}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) => form.setSource(event.target.value)}
              className="font-mono"
            />
          )}
        </Field>
        <Field label={t("company.goals.sheet.rhythm")}>
          {({ id }) => (
            <Select
              id={id}
              data-action="goal-rhythm"
              value={form.rhythm}
              options={(["day", "week", "month"] as const).map((value) => ({
                value,
                label: t(`company.goals.sheet.rhythms.${value}`),
              }))}
              onValueChange={form.setRhythm}
            />
          )}
        </Field>
        {form.dueDay ? (
          <div className="space-y-1.5">
            <span id={dueId} className="block text-subhead font-medium text-ink">
              {t("company.goals.sheet.dueDay")}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <DateField
                labelledBy={dueId}
                value={form.dueDay}
                onChange={form.setDueDay}
                className="min-w-44 flex-1"
              />
              <Button size="sm" variant="quiet" onClick={() => form.setDueDay(null)}>
                {t("company.goals.sheet.noDueDay")}
              </Button>
            </div>
          </div>
        ) : (
          <Button
            size="sm"
            data-action="add-due-day"
            icon={<Plus aria-hidden />}
            onClick={() => form.setDueDay(dayKey(Date.now()))}
          >
            {t("company.goals.sheet.addDueDay")}
          </Button>
        )}
        {form.aim ? (
          <p
            role="status"
            data-goal-reads
            className="rounded-xl bg-fill-1 px-3.5 py-2.5 text-subhead text-pretty break-words"
          >
            {t("company.goals.sheet.goodIs", { good: words.sentence(form.aim) })}
          </p>
        ) : null}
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
  const formId = useId();
  const form = useProjectForm({ goalId: goal.id, project, onDone: () => onOpenChange(false) });
  const onSave = (event: FormEvent) => {
    event.preventDefault();
    form.save();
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
          disabled={!form.ready}
          busy={form.saving}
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
              value={form.title}
              aria-describedby={describedBy}
              onChange={(event) => form.setTitle(event.target.value)}
            />
          )}
        </Field>
      </form>
    </Sheet>
  );
}
