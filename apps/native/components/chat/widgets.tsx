import type { GoalView } from "@novogent/api/schemas/goals";
import {
  type CalendarEvent,
  eventReminder,
  eventWhen,
  WIDGET_TONE_SLOTS,
  widgetDeltaMood,
  widgetDeltaText,
  widgetFigure,
  widgetFraction,
  widgetRows,
  type FigureWidget,
  type Widget,
  type WidgetDelta,
  type WidgetShare,
  type WidgetTone,
} from "@novogent/core";
import { useApi, useBudgetCard } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarPlus,
  ChevronRight,
} from "lucide-react-native";
import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { ScopedTheme, useCSSVariable } from "uniwind";

import { BudgetMeter, useMoney } from "@/components/company/budget";
import { addEvent, KEEPS_REMINDER } from "@/lib/add-event";
import { go, type Path as Address } from "@/lib/go";

// What a Bot sends is coloured as its data needs (AGENTS.md "Design comes from the tokens"): a
// tone tints the card with one data hue, and the slices and bars take the data palette in order.

const SERIES = Array.from({ length: 8 }, (_, index) => `--color-data-${index + 1}`);

/** The data palette, and the hue the card's own line, bar and ring are drawn in. */
const useSeries = () => useCSSVariable(SERIES).map(String);
const CardHue = createContext(1);
function useHue(): string {
  const series = useSeries();
  return series[useContext(CardHue) - 1] ?? "";
}

function useLanguage(): string {
  const { i18n } = useTranslation();
  return i18n.resolvedLanguage ?? i18n.language;
}

/** From this width of the reply two cards stand beside each other. */
const TWO_COLUMNS = 448;
const GAP = 12;

/**
 * Widget lines one after another: one column on a phone, two once the reply is wide enough, and
 * plain figures in a run as a row of tiles across it. The width is set, not taken from the
 * content, because a reply's bubble is as wide as what it holds.
 */
export function WidgetGrid({ items }: { items: Widget[] }) {
  const rows = widgetRows(items);
  const [width, setWidth] = useState(0);
  const two = width >= TWO_COLUMNS;
  const half = Math.floor((width - GAP) / 2);
  return (
    <View
      testID="widgets"
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={{ width: rows.length > 1 ? 640 : 320, maxWidth: "100%", gap: GAP }}
      className="flex-row flex-wrap"
    >
      {rows.map((row, index) =>
        row.kind === "card" ? (
          <View key={index} style={{ width: two ? half : "100%" }}>
            <WidgetCard widget={row.widget} />
          </View>
        ) : (
          <Tiles key={index} items={row.items} />
        ),
      )}
    </View>
  );
}

function Tiles({ items }: { items: FigureWidget[] }) {
  const columns = items.length === 3 ? 3 : 2;
  const rows = Array.from({ length: Math.ceil(items.length / columns) }, (_, row) =>
    items.slice(row * columns, (row + 1) * columns),
  );
  return (
    <View className="w-full gap-1.5">
      {rows.map((row, index) => (
        <View key={index} className="flex-row gap-1.5">
          {row.map((widget, tile) => (
            <FigureTile key={tile} widget={widget} />
          ))}
          {row.length < columns ? <View style={{ flex: columns - row.length }} /> : null}
        </View>
      ))}
    </View>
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

/** A widget's ground: the page's, the ink plate, or that ground tinted 14 % with its tone's hue. */
function ToneGround({
  tone,
  className,
  children,
}: {
  tone: WidgetTone;
  className: string;
  children: ReactNode;
}) {
  const slot = WIDGET_TONE_SLOTS[tone];
  const box = (
    <CardHue.Provider value={slot ?? 1}>
      <View className={`overflow-hidden ${tone === "dark" ? "bg-plate" : "bg-bg"} ${className}`}>
        {tone !== "dark" && slot !== null ? <Tint /> : null}
        {children}
      </View>
    </CardHue.Provider>
  );
  return tone === "dark" ? <ScopedTheme theme="dark">{box}</ScopedTheme> : box;
}

function Tint() {
  return <View className="absolute inset-0" style={{ backgroundColor: useHue(), opacity: 0.14 }} />;
}

/** The card a widget sits on: the ground's colour, so it stands apart from the reply's bubble. */
function Shell({
  kind,
  tone,
  label,
  note,
  children,
}: {
  kind: Widget["kind"];
  tone: WidgetTone;
  label: string;
  note?: string | null;
  children: ReactNode;
}) {
  return (
    <ToneGround tone={tone} className="gap-3 rounded-3xl p-4">
      <View testID={`widget-${kind}`}>
        <Text size="footnote" tone="ink-2" strong numberOfLines={2}>
          {label}
        </Text>
        {note ? (
          <Text size="caption" tone="ink-3" numberOfLines={2}>
            {note}
          </Text>
        ) : null}
      </View>
      {children}
    </ToneGround>
  );
}

/** A plain figure as a tile in a row: the value in Roundo over its label, on the card's ground. */
function FigureTile({ widget }: { widget: FigureWidget }) {
  const language = useLanguage();
  // A tile is a third of a phone's bubble: money takes its narrow sign ("₺", not "TRY").
  const shown = widgetFigure(widget.value, widget.unit, language, { compact: true, narrow: true });
  return (
    <View
      style={{ flex: 1 }}
      accessible
      accessibilityLabel={[widget.label, shown.main, shown.unit].filter(Boolean).join(" ")}
    >
      <ToneGround tone={widget.tone} className="flex-1 rounded-2xl px-3 py-2.5">
        <View className="flex-row flex-wrap items-baseline gap-x-1">
          <Text size="title" className="tabular-nums">
            {shown.main}
          </Text>
          {shown.unit ? (
            <Text size="caption" tone="ink-2">
              {shown.unit}
            </Text>
          ) : null}
        </View>
        <Text size="caption" tone="ink-2">
          {widget.label}
        </Text>
      </ToneGround>
    </View>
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
    <View className="shrink flex-row flex-wrap items-baseline gap-x-1.5">
      <Text size="large" className="tabular-nums">
        {shown.main}
      </Text>
      {shown.unit ? (
        <Text size="subhead" tone="ink-2">
          {shown.unit}
        </Text>
      ) : null}
    </View>
  );
}

const MOOD = {
  good: { box: "bg-success-soft", icon: "success" },
  bad: { box: "bg-danger-soft", icon: "danger" },
  neutral: { box: "bg-fill-2", icon: "ink-2" },
} as const;

/** A change as a pill: its sign in words, its arrow, and green or red by whether it is good news. */
function DeltaPill({
  delta,
  good,
  label,
}: {
  delta: WidgetDelta;
  good: "up" | "down";
  label?: string;
}) {
  const language = useLanguage();
  const mood = widgetDeltaMood(delta, good);
  const { box, icon } = MOOD[mood === "good" || mood === "bad" ? mood : "neutral"];
  return (
    <View className={`flex-row items-center gap-0.5 self-start rounded-full px-2 py-0.5 ${box}`}>
      <Icon
        icon={delta.value > 0 ? ArrowUpRight : delta.value < 0 ? ArrowDownRight : ArrowRight}
        size={14}
        tone={icon}
      />
      <Text size="caption" strong className="shrink tabular-nums">
        {widgetDeltaText(delta, language)}
        {label ? (
          <Text size="caption" tone="ink-2">
            {` ${label}`}
          </Text>
        ) : null}
      </Text>
    </View>
  );
}

const SPARK_HEIGHT = 40;

/** The line of earlier values under a figure, drawn in the card's hue. */
function Sparkline({ points }: { points: number[] }) {
  const hue = useHue();
  const [width, setWidth] = useState(0);
  const path = useMemo(() => {
    if (points.length < 2 || width === 0) return null;
    const low = Math.min(...points);
    const span = Math.max(...points) - low || 1;
    const step = width / (points.length - 1);
    const line = points
      .map(
        (point, index) =>
          `${(index * step).toFixed(2)},${(36 - ((point - low) / span) * 32).toFixed(2)}`,
      )
      .join(" L");
    return {
      line: `M${line}`,
      area: `M0,${SPARK_HEIGHT} L${line} L${width},${SPARK_HEIGHT} Z`,
    };
  }, [points, width]);
  if (points.length < 2) return null;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={{ height: SPARK_HEIGHT }}
    >
      {path ? (
        <Svg width={width} height={SPARK_HEIGHT}>
          <Path d={path.area} fill={hue} opacity={0.15} />
          <Path
            d={path.line}
            fill="none"
            stroke={hue}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </Svg>
      ) : null}
    </View>
  );
}

function MetricCard({ widget }: { widget: Extract<Widget, { kind: "metric" }> }) {
  return (
    <Shell kind="metric" tone={widget.tone} label={widget.label} note={widget.note}>
      <View className="flex-row flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <Figure value={widget.value} unit={widget.unit} />
        {widget.delta ? <DeltaPill delta={widget.delta} good={widget.good} /> : null}
      </View>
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

const RADIUS = 15.5;
const ROUND = 2 * Math.PI * RADIUS;

/** One arc of a ring in a 36-wide drawing, `from` along it for `length`. */
function Arc({
  color,
  width,
  length,
  from = 0,
  round = false,
}: {
  color: string;
  width: number;
  length: number;
  from?: number;
  round?: boolean;
}) {
  return (
    <Circle
      cx={18}
      cy={18}
      r={RADIUS}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap={round ? "round" : "butt"}
      strokeDasharray={`${length.toFixed(2)} ${ROUND.toFixed(2)}`}
      strokeDashoffset={-from}
    />
  );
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
  const hue = useHue();
  const track = String(useCSSVariable("--color-fill-2"));
  const share = Math.max(0, value / target);
  const shown = Math.min(1, share);
  const fraction = widgetFraction([value, target]);
  const goal = widgetFigure(target, unit, language, { compact: true, fraction });
  const meter = {
    accessible: true,
    accessibilityRole: "progressbar",
    accessibilityLabel: label,
    accessibilityValue: { text: percent(share) },
  } as const;
  const of = (
    <Text size="subhead" tone="ink-2" className="tabular-nums">
      {t("chat.widget.of", { target: [goal.main, goal.unit].filter(Boolean).join(" ") })}
    </Text>
  );
  if (shape === "ring")
    return (
      <View className="flex-row items-center gap-4">
        <View {...meter} className="size-20 items-center justify-center">
          <View className="absolute inset-0 -rotate-90">
            <Svg width={80} height={80} viewBox="0 0 36 36">
              <Arc color={track} width={3.5} length={ROUND} />
              {shown > 0 ? <Arc color={hue} width={3.5} length={shown * ROUND} round /> : null}
            </Svg>
          </View>
          <Text size="subhead" strong maxFontSizeMultiplier={1.3} className="tabular-nums">
            {percent(share)}
          </Text>
        </View>
        <View className="shrink">
          <Figure value={value} unit={unit} fraction={fraction} />
          {of}
        </View>
      </View>
    );
  return (
    <View className="gap-2">
      <View className="flex-row flex-wrap items-baseline justify-between gap-x-3">
        <Figure value={value} unit={unit} fraction={fraction} />
        {of}
      </View>
      <View {...meter} className="h-2 overflow-hidden rounded-full bg-fill-2">
        <View
          className="h-full rounded-full"
          style={{ width: `${Math.max(shown > 0 ? 2 : 0, shown * 100)}%`, backgroundColor: hue }}
        />
      </View>
      {unit === "%" && target === 100 ? null : (
        <Text size="caption" tone="ink-2" className="tabular-nums">
          {t("chat.widget.done", { percent: percent(share) })}
        </Text>
      )}
    </View>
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
  color,
  unit,
  fraction,
  share,
}: {
  item: WidgetShare;
  color: string;
  unit: string | null;
  fraction: number;
  share: string;
}) {
  const language = useLanguage();
  const shown = widgetFigure(item.value, unit, language, { compact: true, fraction });
  const value = [shown.main, shown.unit].filter(Boolean).join(" ");
  return (
    <View
      accessible
      accessibilityLabel={[item.name, value, share].join(", ")}
      className="flex-row items-center gap-2"
    >
      <View className="size-2.5 rounded-full" style={{ backgroundColor: color }} />
      <Text size="footnote" numberOfLines={2} className="flex-1">
        {item.name}
      </Text>
      <Text size="footnote" className="tabular-nums">
        {value}
      </Text>
      <Text size="footnote" tone="ink-2" className="min-w-10 text-end tabular-nums">
        {share}
      </Text>
    </View>
  );
}

function BreakdownCard({ widget }: { widget: Extract<Widget, { kind: "breakdown" }> }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const percent = usePercent();
  const series = useSeries();
  const total = widget.items.reduce((sum, item) => sum + item.value, 0);
  const fraction = widgetFraction(widget.items.map((item) => item.value));
  // The ring holds the figure with its currency or percent sign; a word unit stays in the list.
  const sum = widgetFigure(total, widget.unit, language, { compact: true, fraction }).main;
  const part = (value: number) => (total > 0 ? (value / total) * ROUND : 0);
  return (
    <Shell kind="breakdown" tone={widget.tone} label={widget.label} note={widget.note}>
      <View className="items-center gap-4">
        <View
          accessible
          accessibilityLabel={`${t("chat.widget.total")} ${sum}`}
          className="size-28 items-center justify-center"
        >
          <View className="absolute inset-0 -rotate-90">
            <Svg width={112} height={112} viewBox="0 0 36 36">
              {widget.items.map((item, index) => {
                const length = part(item.value);
                const gap = widget.items.length > 1 && length > 1.2 ? 0.8 : 0;
                const before = widget.items
                  .slice(0, index)
                  .reduce((from, each) => from + part(each.value), 0);
                return (
                  <Arc
                    key={index}
                    color={series[index % 8] ?? ""}
                    width={4.5}
                    length={Math.max(0, length - gap)}
                    from={before}
                  />
                );
              })}
            </Svg>
          </View>
          <Text size="caption" tone="ink-2" maxFontSizeMultiplier={1.2}>
            {t("chat.widget.total")}
          </Text>
          <Text size="title" maxFontSizeMultiplier={1.2} className="tabular-nums">
            {sum}
          </Text>
        </View>
        <View className="w-full gap-1.5">
          {widget.items.map((item, index) => (
            <ShareRow
              key={index}
              item={item}
              color={series[index % 8] ?? ""}
              unit={widget.unit}
              fraction={fraction}
              share={percent(total > 0 ? item.value / total : 0)}
            />
          ))}
        </View>
      </View>
    </Shell>
  );
}

function RankingCard({ widget }: { widget: Extract<Widget, { kind: "ranking" }> }) {
  const language = useLanguage();
  const series = useSeries();
  const items = [...widget.items].sort((one, other) => other.value - one.value);
  const top = items[0]?.value || 1;
  const fraction = widgetFraction(items.map((item) => item.value));
  return (
    <Shell kind="ranking" tone={widget.tone} label={widget.label} note={widget.note}>
      <View className="gap-2.5">
        {items.map((item, index) => {
          const shown = widgetFigure(item.value, widget.unit, language, {
            compact: true,
            fraction,
          });
          const value = [shown.main, shown.unit].filter(Boolean).join(" ");
          return (
            <View
              key={index}
              accessible
              accessibilityLabel={`${item.name}, ${value}`}
              className="gap-1"
            >
              <View className="flex-row items-baseline gap-2">
                <Text size="footnote" numberOfLines={2} className="flex-1">
                  {item.name}
                </Text>
                <Text size="footnote" className="tabular-nums">
                  {value}
                </Text>
              </View>
              <View className="h-2 rounded-full bg-fill-2">
                <View
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.max(2, (item.value / top) * 100)}%`,
                    backgroundColor: series[index % 8],
                  }}
                />
              </View>
            </View>
          );
        })}
      </View>
    </Shell>
  );
}

/** A time for the person's own calendar, whose form opens filled in for them to save. */
function EventCard({ event, tone }: { event: CalendarEvent; tone: WidgetTone }) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const language = useLanguage();
  const [now] = useState(Date.now);
  const reminder = KEEPS_REMINDER ? eventReminder(event, language) : null;
  const add = () =>
    addEvent(event).catch(() => tell({ tone: "error", text: t("chat.widget.addFailed") }));
  return (
    <Shell kind="event" tone={tone} label={event.title}>
      <View className="gap-1">
        <Text strong>{eventWhen(event, language, now)}</Text>
        {event.place ? (
          <Text size="footnote" tone="ink-2">
            {event.place}
          </Text>
        ) : null}
        {event.note ? (
          <Text size="footnote" tone="ink-2">
            {event.note}
          </Text>
        ) : null}
        {reminder ? (
          <Text size="footnote" tone="ink-2">
            {t("chat.widget.reminder", { when: reminder })}
          </Text>
        ) : null}
      </View>
      <View className="items-start">
        <Button
          size="sm"
          icon={CalendarPlus}
          testID="widget-event-add"
          accessibilityLabel={t("chat.widget.addNamed", { title: event.title })}
          onPress={() => void add()}
        >
          {t("chat.widget.addEvent")}
        </Button>
      </View>
    </Shell>
  );
}

/** What a line that could not be read shows the person: an empty card saying so, by its label. */
function UnreadCard({ label }: { label: string | null }) {
  const { t } = useTranslation();
  return (
    <View
      testID="widget-unread"
      className="min-h-24 justify-center gap-0.5 rounded-3xl border border-dashed border-line-strong p-4"
    >
      {label ? (
        <Text size="footnote" tone="ink-2" strong numberOfLines={2}>
          {label}
        </Text>
      ) : null}
      <Text size="footnote" tone="ink-3">
        {t("chat.widget.unreadable")}
      </Text>
    </View>
  );
}

/** A card waiting for company figures: the label's place and a grey block. */
function Waiting({ tone }: { tone: WidgetTone }) {
  const { t } = useTranslation();
  return (
    <ToneGround tone={tone} className="gap-3 rounded-3xl p-4">
      <View accessible accessibilityLabel={t("common.loading")} accessibilityState={{ busy: true }}>
        <View className="h-3 w-24 rounded-md bg-fill-2" />
      </View>
      <View className="h-12 rounded-xl bg-fill-2" />
    </ToneGround>
  );
}

/** The link a card of company figures ends with, to the page that keeps them. */
function OpenLink({ to, children }: { to: Address; children: string }) {
  return (
    <View className="-mx-1 -mb-1 items-start">
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={children}
        onPress={() => go(to)}
        className="min-h-11 flex-row items-center gap-0.5 px-1"
      >
        <Text size="footnote" tone="ink-2" strong>
          {children}
        </Text>
        <Icon icon={ChevronRight} size={16} tone="ink-2" />
      </Pressable>
    </View>
  );
}

/** A goal's latest value against its target, read live: the reply names it, the company keeps it. */
function GoalCard({ id, tone }: { id: string; tone: WidgetTone }) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const goals = useQuery({ ...orpc.goals.state.queryOptions(), meta: { ownErrorState: true } });
  const goal = goals.data?.goals.find((each) => each.id === id);
  if (goals.isPending) return <Waiting tone={tone} />;
  if (!goal)
    return (
      <Shell kind="goal" tone={tone} label={t("company.goals.title")}>
        <Text size="footnote" tone="ink-2">
          {goals.isError ? t("chat.widget.unread") : t("chat.widget.goalMissing")}
        </Text>
        <OpenLink to="/company/goals">{t("chat.widget.openGoals")}</OpenLink>
      </Shell>
    );
  return <GoalFigures goal={goal} tone={tone} />;
}

function GoalFigures({ goal, tone }: { goal: GoalView; tone: WidgetTone }) {
  const { t } = useTranslation();
  const now = goal.thisWeek?.value ?? goal.recent[0]?.value ?? null;
  const change = goal.thisWeek && goal.lastWeek ? goal.thisWeek.value - goal.lastWeek.value : null;
  const trend = goal.recent.map((each) => each.value).reverse();
  return (
    <Shell kind="goal" tone={tone} label={goal.title}>
      {now === null ? (
        <Text size="footnote" tone="ink-2">
          {t("company.goals.notRead")}
        </Text>
      ) : (
        <Progress
          value={now}
          target={goal.target}
          unit={goal.unit}
          shape="bar"
          label={goal.title}
        />
      )}
      {change !== null ? (
        <DeltaPill
          delta={{ value: change, percent: false }}
          good="up"
          label={t("chat.widget.weekChange")}
        />
      ) : null}
      {trend.length > 1 ? <Sparkline points={trend} /> : null}
      <OpenLink to={`/company/goals?goal=${encodeURIComponent(goal.id)}`}>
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
  if (pending) return <Waiting tone={tone} />;
  if (!standing)
    return (
      <Shell kind="budget" tone={tone} label={label}>
        <Text size="footnote" tone="ink-2">
          {t("chat.widget.unread")}
        </Text>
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
      <View className="flex-row flex-wrap items-baseline gap-x-1.5">
        <Text size="large" className="tabular-nums">
          {money(standing.spentCents)}
        </Text>
        {rule ? (
          <Text size="title" tone="ink-3" className="tabular-nums">
            {t("company.summary.limit", { limit: money(rule.limitCents) })}
          </Text>
        ) : null}
      </View>
      {rule && standing.share !== null ? (
        <BudgetMeter share={standing.share} warnPercent={rule.warnPercent} />
      ) : (
        <Text size="footnote" tone="ink-2">
          {t("company.summary.noBudget")}
        </Text>
      )}
      <OpenLink to="/company/budget">{t("chat.widget.openBudget")}</OpenLink>
    </Shell>
  );
}
