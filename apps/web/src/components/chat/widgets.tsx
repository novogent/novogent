import type { GoalView } from "@novogent/api/schemas/goals";
import {
  calendarFile,
  countsUp,
  eventReminder,
  eventWhen,
  WIDGET_TONE_SLOTS,
  widgetDeltaMood,
  widgetDeltaText,
  widgetFigure,
  widgetFraction,
  widgetRows,
  type CalendarEvent,
  type FigureWidget,
  type Widget,
  type WidgetDelta,
  type WidgetShare,
  type WidgetTone,
} from "@novogent/core";
import { useBudgetCard, useGoalWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarPlus, ChevronRight } from "lucide-react";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";

import { BudgetMeter, useMoney } from "@/components/company/budget";
import { GoalStateMark } from "@/components/company/goal-state";
import { saveFile } from "@/lib/save-file";
import { orpc } from "@/utils/orpc";

// What a Bot sends is coloured as its data needs (AGENTS.md "Design comes from the tokens"): a
// tone tints the card with one data hue, and the slices and bars take the data palette in order.

const hueOf = (slot: number) => `var(--ng-data-${slot})`;
const seriesHue = (index: number) => hueOf((index % 8) + 1);

function useLanguage(): string {
  const { i18n } = useTranslation();
  return i18n.resolvedLanguage ?? i18n.language;
}

/**
 * Widget lines one after another: one column on a phone, two once the reply is wide enough, and
 * plain figures in a run as a row of tiles across it. The width is set, not taken from the
 * content, because a reply's bubble is as wide as what it holds.
 */
export function WidgetGrid({ items }: { items: Widget[] }) {
  const rows = widgetRows(items);
  return (
    <div className={cn("@container max-w-full", rows.length > 1 ? "w-160" : "w-80")}>
      <div data-widgets className="grid grid-cols-1 gap-3 @md:grid-cols-2">
        {rows.map((row, index) =>
          row.kind === "card" ? (
            <WidgetCard key={index} widget={row.widget} />
          ) : (
            <div
              key={index}
              data-tiles
              className={cn(
                "grid gap-1.5 @md:col-span-2",
                row.items.length === 3 ? "grid-cols-3" : "grid-cols-2",
              )}
            >
              {row.items.map((widget, tile) => (
                <FigureTile key={tile} widget={widget} />
              ))}
            </div>
          ),
        )}
      </div>
    </div>
  );
}

function WidgetCard({ widget }: { widget: Widget }) {
  switch (widget.kind) {
    case "metric":
      return <MetricCard widget={widget} />;
    case "progress":
      return <ProgressCard widget={widget} />;
    case "breakdown":
      return <BreakdownCard widget={widget} />;
    case "ranking":
      return <RankingCard widget={widget} />;
    case "goal":
      return <GoalCard id={widget.id} tone={widget.tone} />;
    case "budget":
      return <BudgetCard bot={widget.bot} tone={widget.tone} />;
    case "event":
      return <EventCard event={widget.event} tone={widget.tone} />;
    case "unread":
      return <UnreadCard label={widget.label} />;
  }
}

/**
 * The card a widget sits on: the ground's colour, so it stands apart from the reply's bubble (grey
 * in a phone's white bubble, white in the wide panel's grey one), the ink plate, or tinted with
 * its tone's hue.
 */
function Shell({
  kind,
  tone,
  label,
  note,
  children,
}: {
  kind: Widget["kind"];
  tone: WidgetTone;
  label: ReactNode;
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <figure
      data-widget={kind}
      style={toneHue(tone)}
      className={cn("flex min-w-0 flex-col gap-3 rounded-3xl p-4 shadow-card", toneGround(tone))}
    >
      <figcaption className="flex min-w-0 flex-col">
        <span className="truncate text-footnote font-medium text-ink-2">{label}</span>
        {note ? <span className="truncate text-caption text-ink-3">{note}</span> : null}
      </figcaption>
      {children}
    </figure>
  );
}

/** The data hue a tone draws its line, bar and ring in. */
const toneHue = (tone: WidgetTone) =>
  ({ "--widget-hue": hueOf(WIDGET_TONE_SLOTS[tone] ?? 1) }) as CSSProperties;

/** A widget's ground: the page's, the ink plate, or that ground tinted 14 % with its tone's hue. */
function toneGround(tone: WidgetTone): string {
  if (tone === "dark") return "scheme-dark bg-plate text-ink";
  return WIDGET_TONE_SLOTS[tone] === null
    ? "bg-bg"
    : "bg-[color-mix(in_oklab,var(--widget-hue)_14%,var(--ng-bg))]";
}

/** A plain figure as a tile in a row: the value in Roundo over its label, on the card's ground. */
function FigureTile({ widget }: { widget: FigureWidget }) {
  const language = useLanguage();
  // A tile is a third of a phone's bubble: money takes its narrow sign ("₺", not "TRY").
  const shown = widgetFigure(widget.value, widget.unit, language, { compact: true, narrow: true });
  return (
    <figure
      data-widget="metric"
      data-tile
      style={toneHue(widget.tone)}
      className={cn("flex min-w-0 flex-col rounded-2xl px-3 py-2.5", toneGround(widget.tone))}
    >
      <span className="flex min-w-0 flex-wrap items-baseline gap-x-1">
        <span className="min-w-0 font-heading text-title break-words tabular-nums">
          {shown.main}
        </span>
        {shown.unit ? <span className="text-caption text-ink-2">{shown.unit}</span> : null}
      </span>
      <figcaption className="text-caption break-words text-ink-2">{widget.label}</figcaption>
    </figure>
  );
}

/** A figure in Roundo with its unit set smaller beside it, as the company summary leads. */
function Figure({
  value,
  unit,
  fraction,
}: {
  value: number;
  unit: string | null;
  fraction?: number;
}) {
  const language = useLanguage();
  const shown = widgetFigure(value, unit, language, { compact: true, fraction });
  return (
    <span className="flex min-w-0 items-baseline gap-1.5">
      <span className="truncate font-heading text-large tabular-nums">{shown.main}</span>
      {shown.unit ? <span className="truncate text-subhead text-ink-2">{shown.unit}</span> : null}
    </span>
  );
}

/** A change as a pill: its sign in words, its arrow, and green or red by whether it is good news. */
function DeltaPill({
  delta,
  good,
  label,
}: {
  delta: WidgetDelta;
  /** Which way is better; null colours neither. */
  good: "up" | "down" | null;
  label?: string;
}) {
  const language = useLanguage();
  const mood = good === null ? "flat" : widgetDeltaMood(delta, good);
  const Icon = delta.value > 0 ? ArrowUpRight : delta.value < 0 ? ArrowDownRight : ArrowRight;
  return (
    <span
      data-mood={mood}
      className={cn(
        "inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-caption font-medium tabular-nums text-ink",
        mood === "good" ? "bg-success-soft" : mood === "bad" ? "bg-danger-soft" : "bg-fill-2",
      )}
    >
      <Icon
        aria-hidden
        strokeWidth={2.25}
        className={cn(
          "size-3.5",
          mood === "good" ? "text-success" : mood === "bad" ? "text-danger" : "text-ink-2",
        )}
      />
      {widgetDeltaText(delta, language)}
      {label ? <span className="ms-1 font-normal text-ink-2">{label}</span> : null}
    </span>
  );
}

/** The line of earlier values under a figure, drawn in the card's hue. */
function Sparkline({ points }: { points: number[] }) {
  const path = useMemo(() => {
    if (points.length < 2) return null;
    const low = Math.min(...points);
    const span = Math.max(...points) - low || 1;
    const step = 100 / (points.length - 1);
    const line = points
      .map((point, index) => `${index * step},${(36 - ((point - low) / span) * 32).toFixed(2)}`)
      .join(" L");
    return { line: `M${line}`, area: `M0,40 L${line} L100,40 Z` };
  }, [points]);
  if (!path) return null;
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 40"
      preserveAspectRatio="none"
      className="h-10 w-full overflow-visible"
    >
      <path d={path.area} className="fill-(--widget-hue) opacity-15" />
      <path
        d={path.line}
        fill="none"
        vectorEffect="non-scaling-stroke"
        className="stroke-(--widget-hue)"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MetricCard({ widget }: { widget: Extract<Widget, { kind: "metric" }> }) {
  return (
    <Shell kind="metric" tone={widget.tone} label={widget.label} note={widget.note}>
      <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <Figure value={widget.value} unit={widget.unit} />
        {widget.delta ? <DeltaPill delta={widget.delta} good={widget.good} /> : null}
      </span>
      <Sparkline points={widget.trend} />
    </Shell>
  );
}

function usePercent(): (share: number) => string {
  const language = useLanguage();
  return useMemo(() => {
    const format = new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 0 });
    return (share: number) => format.format(share);
  }, [language]);
}

/** How far a value has come toward its target: a bar, or a ring with the share inside. */
function Progress({
  value,
  target,
  unit,
  shape,
  label,
}: {
  value: number;
  target: number;
  unit: string | null;
  shape: "bar" | "ring";
  label: string;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const percent = usePercent();
  const share = Math.max(0, value / target);
  const shown = Math.min(1, share);
  const fraction = widgetFraction([value, target]);
  const goal = widgetFigure(target, unit, language, { compact: true, fraction });
  const meter = {
    role: "meter",
    "aria-label": label,
    "aria-valuemin": 0,
    "aria-valuemax": 100,
    "aria-valuenow": Math.round(shown * 100),
    "aria-valuetext": percent(share),
  } as const;
  const of = (
    <span className="text-subhead text-ink-2 tabular-nums">
      {t("chat.widget.of", { target: [goal.main, goal.unit].filter(Boolean).join(" ") })}
    </span>
  );
  if (shape === "ring") {
    const length = 2 * Math.PI * 15.5;
    return (
      <span className="flex items-center gap-4">
        <span {...meter} className="relative grid size-20 shrink-0 place-items-center">
          <svg aria-hidden viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
            <circle
              cx="18"
              cy="18"
              r="15.5"
              fill="none"
              strokeWidth="3.5"
              className="stroke-fill-2"
            />
            <circle
              cx="18"
              cy="18"
              r="15.5"
              fill="none"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={`${(shown * length).toFixed(2)} ${length.toFixed(2)}`}
              className="stroke-(--widget-hue)"
            />
          </svg>
          <span className="text-subhead font-medium tabular-nums">{percent(share)}</span>
        </span>
        <span className="flex min-w-0 flex-col">
          <Figure value={value} unit={unit} fraction={fraction} />
          {of}
        </span>
      </span>
    );
  }
  return (
    <span className="flex flex-col gap-2">
      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
        <Figure value={value} unit={unit} fraction={fraction} />
        {of}
      </span>
      <span {...meter} className="block h-2 overflow-hidden rounded-full bg-fill-2">
        <span
          className="block h-full rounded-full bg-(--widget-hue)"
          style={{ width: `${Math.max(shown > 0 ? 2 : 0, shown * 100)}%` }}
        />
      </span>
      {unit === "%" && target === 100 ? null : (
        <span className="text-caption text-ink-2 tabular-nums">
          {t("chat.widget.done", { percent: percent(share) })}
        </span>
      )}
    </span>
  );
}

function ProgressCard({ widget }: { widget: Extract<Widget, { kind: "progress" }> }) {
  return (
    <Shell kind="progress" tone={widget.tone} label={widget.label} note={widget.note}>
      <Progress
        value={widget.value}
        target={widget.target}
        unit={widget.unit}
        shape={widget.shape}
        label={widget.label}
      />
    </Shell>
  );
}

/** A share's value in the widget's unit and its part of the whole. */
function ShareRow({
  item,
  index,
  unit,
  fraction,
  share,
}: {
  item: WidgetShare;
  index: number;
  unit: string | null;
  fraction: number;
  share: string;
}) {
  const language = useLanguage();
  const shown = widgetFigure(item.value, unit, language, { compact: true, fraction });
  return (
    <li className="flex min-w-0 items-center gap-2 text-footnote">
      <span
        aria-hidden
        className="size-2.5 shrink-0 rounded-full"
        style={{ backgroundColor: seriesHue(index) }}
      />
      <span className="min-w-0 flex-1 truncate">{item.name}</span>
      <span className="shrink-0 tabular-nums">
        {[shown.main, shown.unit].filter(Boolean).join(" ")}
      </span>
      <span className="w-10 shrink-0 text-end text-ink-2 tabular-nums">{share}</span>
    </li>
  );
}

function BreakdownCard({ widget }: { widget: Extract<Widget, { kind: "breakdown" }> }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const percent = usePercent();
  const total = widget.items.reduce((sum, item) => sum + item.value, 0);
  const fraction = widgetFraction(widget.items.map((item) => item.value));
  // The ring holds the figure with its currency or percent sign; a word unit stays in the list.
  const sum = widgetFigure(total, widget.unit, language, { compact: true, fraction }).main;
  const length = 2 * Math.PI * 15.5;
  let start = 0;
  return (
    <Shell kind="breakdown" tone={widget.tone} label={widget.label} note={widget.note}>
      {/* Beside its list where the card is wide enough for both, above it where it is not. */}
      <span className="@container block">
        <span className="flex flex-col items-center gap-4 @xs:flex-row">
          <span className="relative grid size-28 shrink-0 place-items-center">
            <svg aria-hidden viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
              {widget.items.map((item, index) => {
                const part = total > 0 ? (item.value / total) * length : 0;
                const gap = widget.items.length > 1 && part > 1.2 ? 0.8 : 0;
                const arc = (
                  <circle
                    key={index}
                    cx="18"
                    cy="18"
                    r="15.5"
                    fill="none"
                    strokeWidth="4.5"
                    strokeDasharray={`${Math.max(0, part - gap).toFixed(2)} ${length.toFixed(2)}`}
                    strokeDashoffset={(-start).toFixed(2)}
                    style={{ stroke: seriesHue(index) }}
                  />
                );
                start += part;
                return arc;
              })}
            </svg>
            <span className="flex flex-col items-center">
              <span className="text-caption text-ink-2">{t("chat.widget.total")}</span>
              <span className="font-heading text-title tabular-nums">{sum}</span>
            </span>
          </span>
          <ul className="flex w-full min-w-0 flex-col gap-1.5 @xs:flex-1">
            {widget.items.map((item, index) => (
              <ShareRow
                key={index}
                item={item}
                index={index}
                unit={widget.unit}
                fraction={fraction}
                share={percent(total > 0 ? item.value / total : 0)}
              />
            ))}
          </ul>
        </span>
      </span>
    </Shell>
  );
}

function RankingCard({ widget }: { widget: Extract<Widget, { kind: "ranking" }> }) {
  const language = useLanguage();
  const items = [...widget.items].sort((one, other) => other.value - one.value);
  const top = items[0]?.value || 1;
  const fraction = widgetFraction(items.map((item) => item.value));
  return (
    <Shell kind="ranking" tone={widget.tone} label={widget.label} note={widget.note}>
      <ol className="flex flex-col gap-2.5">
        {items.map((item, index) => {
          const shown = widgetFigure(item.value, widget.unit, language, {
            compact: true,
            fraction,
          });
          return (
            <li key={index} className="flex flex-col gap-1">
              <span className="flex min-w-0 items-baseline gap-2 text-footnote">
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                <span className="shrink-0 tabular-nums">
                  {[shown.main, shown.unit].filter(Boolean).join(" ")}
                </span>
              </span>
              <span aria-hidden className="block h-2 rounded-full bg-fill-2">
                <span
                  className="block h-full rounded-full"
                  style={{
                    width: `${Math.max(2, (item.value / top) * 100)}%`,
                    backgroundColor: seriesHue(index),
                  }}
                />
              </span>
            </li>
          );
        })}
      </ol>
    </Shell>
  );
}

/** A time for the person's own calendar, saved as the file every calendar app opens. */
function EventCard({ event, tone }: { event: CalendarEvent; tone: WidgetTone }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [now] = useState(Date.now);
  const reminder = eventReminder(event, language);
  const save = () =>
    saveFile(
      new Blob([calendarFile(event, Date.now())], { type: "text/calendar;charset=utf-8" }),
      `${event.title}.ics`,
    );
  return (
    <Shell
      kind="event"
      tone={tone}
      label={<span className="break-words whitespace-normal">{event.title}</span>}
    >
      <span className="flex min-w-0 flex-col gap-1 break-words">
        <span className="text-body font-medium">{eventWhen(event, language, now)}</span>
        {event.place ? <span className="text-footnote text-ink-2">{event.place}</span> : null}
        {event.note ? <span className="text-footnote text-ink-2">{event.note}</span> : null}
        {reminder ? (
          <span className="text-footnote text-ink-2">
            {t("chat.widget.reminder", { when: reminder })}
          </span>
        ) : null}
      </span>
      <Button
        size="sm"
        className="self-start"
        aria-label={t("chat.widget.addNamed", { title: event.title })}
        onClick={save}
      >
        <CalendarPlus aria-hidden />
        {t("chat.widget.addEvent")}
      </Button>
    </Shell>
  );
}

/** What a line that could not be read shows the person: an empty card saying so, by its label. */
function UnreadCard({ label }: { label: string | null }) {
  const { t } = useTranslation();
  return (
    <figure
      data-widget="unread"
      className="flex min-h-24 min-w-0 flex-col justify-center gap-0.5 rounded-3xl border border-dashed border-line-strong p-4"
    >
      {label ? (
        <figcaption className="truncate text-footnote font-medium text-ink-2">{label}</figcaption>
      ) : null}
      <span className="text-footnote text-ink-3">{t("chat.widget.unreadable")}</span>
    </figure>
  );
}

/** A card waiting for company figures: the label's place and a grey block. */
function Waiting({ kind, tone }: { kind: Widget["kind"]; tone: WidgetTone }) {
  return (
    <Shell
      kind={kind}
      tone={tone}
      label={<span className="inline-block h-3 w-24 animate-pulse rounded-md bg-fill-2" />}
    >
      <span aria-hidden className="block h-12 animate-pulse rounded-xl bg-fill-2" />
    </Shell>
  );
}

/** The link a card of company figures ends with, to the page that keeps them; `goal` opens that goal. */
function OpenLink({
  to,
  goal,
  children,
}: {
  to: "/company/goals" | "/company/budget";
  goal?: string;
  children: ReactNode;
}) {
  const className =
    "-mx-1 -mb-1 inline-flex min-h-control-sm items-center gap-0.5 self-start rounded-lg px-1 text-footnote font-medium text-ink-2 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-focus-ring";
  const words = (
    <>
      {children}
      <ChevronRight aria-hidden className="size-4" strokeWidth={2} />
    </>
  );
  return to === "/company/goals" ? (
    <Link to={to} search={goal ? { goal } : {}} className={className}>
      {words}
    </Link>
  ) : (
    <Link to={to} className={className}>
      {words}
    </Link>
  );
}

/** A goal's latest value against its target, read live: the reply names it, the company keeps it. */
function GoalCard({ id, tone }: { id: string; tone: WidgetTone }) {
  const { t } = useTranslation();
  const goals = useQuery({ ...orpc.goals.state.queryOptions(), meta: { ownErrorState: true } });
  const goal = goals.data?.goals.find((each) => each.id === id);
  if (goals.isPending) return <Waiting kind="goal" tone={tone} />;
  if (!goal)
    return (
      <Shell kind="goal" tone={tone} label={t("company.goals.title")}>
        <span className="text-footnote text-ink-2">
          {goals.isError ? t("chat.widget.unread") : t("chat.widget.goalMissing")}
        </span>
        <OpenLink to="/company/goals">{t("chat.widget.openGoals")}</OpenLink>
      </Shell>
    );
  return <GoalFigures goal={goal} tone={tone} />;
}

function GoalFigures({ goal, tone }: { goal: GoalView; tone: WidgetTone }) {
  const { t } = useTranslation();
  const now = goal.thisWeek?.value ?? goal.recent[0]?.value ?? null;
  const change = goal.thisWeek && goal.lastWeek ? goal.thisWeek.value - goal.lastWeek.value : null;
  const words = useGoalWords();
  const trend = goal.recent.map((each) => each.value).reverse();
  return (
    <Shell kind="goal" tone={tone} label={goal.title}>
      {now === null ? (
        <span className="text-footnote text-ink-2">{t("company.goals.notRead")}</span>
      ) : !countsUp(goal) ? (
        <span className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-heading text-large tabular-nums">{words.value(goal, now)}</span>
          <span className="text-subhead text-ink-2 tabular-nums">{words.good(goal)}</span>
        </span>
      ) : (
        <Progress
          value={now}
          target={goal.target}
          unit={goal.unit}
          shape="bar"
          label={goal.title}
        />
      )}
      {goal.standing ? <GoalStateMark standing={goal.standing} pill /> : null}
      {change !== null && goal.kind !== "yesNo" ? (
        <DeltaPill
          delta={{ value: change, percent: false }}
          good={goal.kind === "atLeast" ? "up" : goal.kind === "atMost" ? "down" : null}
          label={t("chat.widget.weekChange")}
        />
      ) : null}
      {trend.length > 1 && goal.kind !== "yesNo" ? <Sparkline points={trend} /> : null}
      <OpenLink to="/company/goals" goal={goal.id}>
        {t("chat.widget.openGoals")}
      </OpenLink>
    </Shell>
  );
}

/** This month's spend against the company's budget or a Bot's, read live. */
function BudgetCard({ bot, tone }: { bot: string | null; tone: WidgetTone }) {
  const { t } = useTranslation();
  const money = useMoney();
  const { pending, month, label, standing } = useBudgetCard(bot);
  if (pending) return <Waiting kind="budget" tone={tone} />;
  if (!standing)
    return (
      <Shell kind="budget" tone={tone} label={label}>
        <span className="text-footnote text-ink-2">{t("chat.widget.unread")}</span>
        <OpenLink to="/company/budget">{t("chat.widget.openBudget")}</OpenLink>
      </Shell>
    );
  const { rule } = standing;
  return (
    <Shell
      kind="budget"
      tone={tone}
      label={label}
      note={month ? t("company.summary.soFar", { month }) : null}
    >
      <span className="flex flex-wrap items-baseline gap-x-1.5">
        <span className="font-heading text-large tabular-nums">{money(standing.spentCents)}</span>
        {rule ? (
          <span className="font-heading text-title text-ink-3 tabular-nums">
            {t("company.summary.limit", { limit: money(rule.limitCents) })}
          </span>
        ) : null}
      </span>
      {rule && standing.share !== null ? (
        <BudgetMeter share={standing.share} warnPercent={rule.warnPercent} />
      ) : (
        <span className="text-footnote text-ink-2">{t("company.summary.noBudget")}</span>
      )}
      <OpenLink to="/company/budget">{t("chat.widget.openBudget")}</OpenLink>
    </Shell>
  );
}
