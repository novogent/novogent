import { MOST_GROWTH } from "@novogent/ui-native/large-text";
import type { BudgetScope, BudgetState } from "@novogent/api/schemas/budget";
import {
  AMOUNT_STEP_CENTS,
  useBudgetEditor,
  useBudgetExplain,
  useBudgetTitle,
  useMoney,
  useMonthName,
  useResumeBot,
  useSigns,
  useSpentPercent,
  WARN_STEP,
  type SpendDay,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Minus, Plus, TriangleAlert } from "lucide-react-native";
import { type ComponentRef, type ReactNode, useRef, useState } from "react";
import { I18nManager, TextInput, View } from "react-native";
import Svg, { Circle, Line, Rect } from "react-native-svg";
import { ScopedTheme, useCSSVariable } from "uniwind";

import { PlanLine } from "@/components/settings/plan-line";

import { usePlanOf } from "./plan-use";

export { useBudgetTitle, useMoney, useMonthName, type SpendDay };

const meterValue = (share: number) => Math.min(100, Math.max(0, Math.round(share * 100)));

/**
 * How much of a budget is spent, as a bar with a tick at the warning share: `lg` is the month's
 * summary in lime, `md` a row's in the ink. Past the warning share the bar turns to the warning
 * colour, at the limit to danger.
 */
export function BudgetMeter({
  share,
  warnPercent,
  size = "md",
}: {
  share: number;
  warnPercent: number;
  size?: "md" | "lg";
}) {
  const { t } = useTranslation();
  const percent = useSpentPercent();
  const width = Math.min(100, Math.max(share > 0 ? 2 : 0, Math.round(share * 100)));
  const tone =
    share >= 1
      ? "bg-danger"
      : share * 100 >= warnPercent
        ? "bg-warning"
        : size === "lg"
          ? "bg-highlight"
          : "bg-ink";
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t("company.budget.meter")}
      accessibilityValue={{ min: 0, max: 100, now: meterValue(share), text: percent(share) }}
      className={`rounded-full bg-line ${size === "lg" ? "h-2" : "h-1.5 overflow-hidden"}`}
    >
      <View className={`h-full rounded-full ${tone}`} style={{ width: `${width}%` }} />
      <View
        className={`absolute w-0.5 rounded-full bg-ink-3 ${size === "lg" ? "-inset-y-0.75" : "inset-y-0"}`}
        style={{ start: `${warnPercent}%` }}
      />
    </View>
  );
}

/** The track of a row's meter with nothing on it, for a Bot or team without a budget. */
export function NoBudgetMeter() {
  return <View className="h-1.5 rounded-full bg-line opacity-35" />;
}

const RADIUS = 42;
const RING = 2 * Math.PI * RADIUS;

/**
 * The company's spend as a share of its limit: a lime arc around the percent on the budget's dark
 * card, the warning colour past the share it warns at and danger at the limit.
 */
export function SpendRing({
  share,
  warnPercent,
  size,
  caption,
}: {
  share: number;
  warnPercent: number;
  size: "md" | "lg";
  caption?: string;
}) {
  const { t } = useTranslation();
  const percent = useSpentPercent();
  const [track, danger, warning, highlight] = useCSSVariable([
    "--color-fill-3",
    "--color-danger",
    "--color-warning",
    "--color-highlight",
  ]);
  const arc = RING * Math.min(1, Math.max(0, share));
  const tone = share >= 1 ? danger : share * 100 >= warnPercent ? warning : highlight;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t("company.budget.meter")}
      accessibilityValue={{ min: 0, max: 100, now: meterValue(share), text: percent(share) }}
      className={`items-center justify-center ${size === "lg" ? "size-26" : "size-23"}`}
    >
      <View className="absolute inset-0 -rotate-90">
        <Svg width="100%" height="100%" viewBox="0 0 100 100">
          <Circle cx={50} cy={50} r={RADIUS} fill="none" strokeWidth={10} stroke={String(track)} />
          {arc > 0 ? (
            <Circle
              cx={50}
              cy={50}
              r={RADIUS}
              fill="none"
              strokeWidth={10}
              strokeLinecap="round"
              strokeDasharray={[arc, RING]}
              stroke={String(tone)}
            />
          ) : null}
        </Svg>
      </View>
      <Text size="headline" maxFontSizeMultiplier={1.2} className="tabular-nums">
        {percent(share)}
      </Text>
      {caption ? (
        <Text size="caption" tone="ink-2" maxFontSizeMultiplier={1.2}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

/** The budget's card on the page: the ink plate, so the month's figure is the first thing read. */
export function SpendPlate({
  className,
  testID,
  children,
}: {
  className?: string;
  testID?: string;
  children: ReactNode;
}) {
  return (
    <ScopedTheme theme="dark">
      <View testID={testID} className={`rounded-3xl bg-plate ${className ?? ""}`}>
        {children}
      </View>
    </ScopedTheme>
  );
}

const TICK_WIDTH = 64;

/**
 * The cost of each day as a bar on a baseline: today's in lime with an ink edge, a day without
 * spend as a stub, and the budget's daily share as a dashed line. `top` is a full bar's cost; a
 * tick at the first or last bar sits flush with the chart's edge. A screen reader hears `label`
 * and each day that cost something.
 */
export function SpendBars({
  days,
  top,
  pace = null,
  label,
  ticks = [],
  height,
  testID,
}: {
  days: readonly SpendDay[];
  top: number;
  pace?: number | null;
  label: string;
  ticks?: readonly { at: number; label: string }[];
  height: number;
  testID?: string;
}) {
  const [width, setWidth] = useState(0);
  const [bar, today, ink, quiet, dashes] = useCSSVariable([
    "--color-data-1",
    "--color-highlight",
    "--color-ink",
    "--color-line",
    "--color-ink-3",
  ]).map(String);
  const scale = top > 0 ? top : 1;
  const last = days.length - 1;
  const gap = days.length > 45 ? 1 : 2;
  const each = days.length > 0 ? (width - gap * last) / days.length : 0;
  const paceAt = pace ? height - Math.min(1, pace / scale) * height : null;
  const spoken = days.filter((day) => day.cost !== null && day.cost > 0).map((day) => day.title);
  return (
    <View className="gap-2">
      <View
        testID={testID}
        accessible
        accessibilityRole="image"
        accessibilityLabel={[label, ...spoken].join(". ")}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        // A drawing has no logical sides, so a language read from the right mirrors it whole.
        style={{ height, transform: I18nManager.isRTL ? [{ scaleX: -1 }] : [] }}
      >
        {width > 0 ? (
          <Svg width={width} height={height}>
            {days.map((day, index) => {
              const spent = day.cost !== null && day.cost > 0;
              const tall = spent ? Math.max(3, ((day.cost ?? 0) / scale) * height) : 3;
              const edge = day.today ? 0.75 : 0;
              return (
                <Rect
                  key={day.day}
                  x={index * (each + gap) + edge}
                  y={height - tall + edge}
                  width={Math.max(0.5, each - edge * 2)}
                  height={Math.max(0.5, tall - edge * 2)}
                  rx={Math.min(3, each / 3)}
                  fill={day.today ? today : spent ? bar : quiet}
                  stroke={day.today ? ink : undefined}
                  strokeWidth={day.today ? 1.5 : 0}
                />
              );
            })}
            {paceAt === null ? null : (
              <Line
                x1={0}
                x2={width}
                y1={paceAt}
                y2={paceAt}
                stroke={dashes}
                strokeWidth={1.5}
                strokeDasharray={[4, 4]}
              />
            )}
            <Line x1={0} x2={width} y1={height} y2={height} stroke={quiet} strokeWidth={1} />
          </Svg>
        ) : null}
      </View>
      {ticks.length > 0 ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="h-5"
        >
          {ticks.map((tick) => (
            <View
              key={tick.at}
              className={`absolute ${tick.at === 0 ? "items-start" : tick.at === last ? "items-end" : "items-center"}`}
              style={{
                width: TICK_WIDTH,
                ...(tick.at === 0
                  ? { start: 0 }
                  : tick.at === last
                    ? { end: 0 }
                    : { start: (tick.at + 0.5) * (each + gap) - TICK_WIDTH / 2 }),
              }}
            >
              <Text
                size="caption"
                tone="ink-3"
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                className="tabular-nums"
              >
                {tick.label}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Whose budget an editor changes: the scope, the name it goes by and its mark for the panel. */
export interface BudgetSubject {
  scope: BudgetScope;
  /** The Bot's name, the team lead's, or the company's. */
  name: string;
  mark?: ReactNode;
}

/** A number between a step down and a step up, with its sign where the language writes it. */
function Stepper({
  testID,
  label,
  value,
  onChange,
  sign,
  error,
  decimal = false,
  less,
  more,
  focus = false,
}: {
  testID: string;
  label: string;
  value: string;
  onChange: (text: string) => void;
  sign: { sign: string; first: boolean };
  error: string | null;
  decimal?: boolean;
  less: { label: string; disabled: boolean; onPress: () => void };
  more: { label: string; disabled: boolean; onPress: () => void };
  focus?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const [opened] = useState(value);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const selection = String(useCSSVariable("--color-focus-ring"));
  const edge = error ? "border-danger" : focused ? "border-focus-ring" : "border-transparent";
  return (
    <View className="gap-1.5">
      <Text size="footnote" tone="ink-2">
        {label}
      </Text>
      <View className="flex-row items-center gap-2">
        <IconButton icon={Minus} variant="soft" {...less} />
        <View
          className={`min-h-control-field flex-1 flex-row items-center gap-1 rounded-lg border-2 bg-fill-1 px-3 ${edge}`}
        >
          <Text size="headline" tone="ink-2" className="min-w-5">
            {sign.first ? sign.sign : ""}
          </Text>
          <TextInput
            ref={input}
            maxFontSizeMultiplier={MOST_GROWTH}
            testID={testID}
            accessibilityLabel={label}
            accessibilityHint={error ?? undefined}
            value={value}
            onChangeText={onChange}
            autoFocus={focus}
            keyboardType={decimal ? "decimal-pad" : "number-pad"}
            autoComplete="off"
            selectionColor={selection}
            onFocus={() => {
              setFocused(true);
              // Typing replaces the number it opened with. `selectTextOnFocus` selects again after the
              // first digit on Android, and the second digit then takes its place.
              if (value !== "" && value === opened) input.current?.setSelection(0, value.length);
            }}
            onBlur={() => setFocused(false)}
            className="flex-1 py-1 text-center font-heading text-headline text-ink"
          />
          <Text size="headline" tone="ink-2" className="min-w-5">
            {sign.first ? "" : sign.sign}
          </Text>
        </View>
        <IconButton icon={Plus} variant="soft" {...more} />
      </View>
      {error ? (
        <Text
          testID="problem"
          size="footnote"
          tone="danger"
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Sets, changes or removes the company's budget, a Bot's or a team's: the monthly limit with a
 * step either way, the share at which everyone is told, and what the new limit means for this
 * month's spend. As the wide page's panel it says what it saved in place; in a sheet it closes on a
 * save and the notice carries the undo. Only the superadmin changes budgets: anyone else reads the
 * limit and the spend by model.
 */
export function BudgetEditor({
  state,
  subject,
  variant,
  onDone,
  focus = false,
}: {
  state: BudgetState;
  subject: BudgetSubject;
  variant: "panel" | "sheet";
  onDone?: () => void;
  /** Takes the focus into the limit, for a panel a Change button just opened. */
  focus?: boolean;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const signs = useSigns();
  const title = useBudgetTitle();
  const explain = useBudgetExplain();
  const { scope, name } = subject;
  const form = useBudgetEditor({ state, scope, stays: variant === "panel", onDone });
  const { rule, spend } = form;

  const head = (
    <>
      {variant === "panel" ? (
        <View className="flex-row items-center gap-3">
          {subject.mark}
          <View className="flex-1">
            <Text size="title" accessibilityRole="header" numberOfLines={2}>
              {title(scope, name)}
            </Text>
            <Text size="footnote" tone="ink-2" className="tabular-nums">
              {form.spent}
            </Text>
          </View>
        </View>
      ) : null}
      <Text size="footnote" tone="ink-2">
        {explain(scope, name)}
      </Text>
      {variant === "sheet" ? (
        <Text size="footnote" tone="ink-2" className="tabular-nums">
          {form.spent}
        </Text>
      ) : null}
      {form.stopped ? (
        <Notice tone="warning" icon={TriangleAlert}>
          {form.stopped}
        </Notice>
      ) : null}
    </>
  );
  const preview = form.preview ? (
    <View className="gap-1.5">
      <BudgetMeter share={form.preview.share} warnPercent={form.preview.warnPercent} />
      <Text size="footnote" tone="ink-2" className="tabular-nums">
        {form.preview.line}
      </Text>
    </View>
  ) : null;
  const byModel = spend ? <ByModel spend={spend} /> : null;

  if (!state.canEdit)
    return (
      <View testID="budget-read" className="gap-4">
        {head}
        <View className="flex-row gap-3">
          <Figure
            label={t("company.budget.sheet.amount")}
            value={rule ? money(rule.limitCents) : t("company.budget.none")}
          />
          {rule ? (
            <Figure
              label={t("company.budget.sheet.warn")}
              value={t("company.budget.percent", { percent: rule.warnPercent })}
            />
          ) : null}
        </View>
        {preview}
        {byModel}
        <Text size="footnote" tone="ink-3">
          {t("company.budget.sheet.readOnly")}
        </Text>
      </View>
    );

  return (
    <View testID="budget-editor" className="gap-4">
      {head}
      <Stepper
        testID="budget-limit"
        label={t("company.budget.sheet.amount")}
        value={form.amount}
        onChange={form.setAmount}
        sign={signs.money}
        error={form.amountError}
        decimal
        focus={focus}
        less={{
          label: t("company.budget.sheet.less", { step: money(AMOUNT_STEP_CENTS) }),
          disabled: !form.canLower,
          onPress: () => form.stepAmount(-AMOUNT_STEP_CENTS),
        }}
        more={{
          label: t("company.budget.sheet.more", { step: money(AMOUNT_STEP_CENTS) }),
          disabled: false,
          onPress: () => form.stepAmount(AMOUNT_STEP_CENTS),
        }}
      />
      <Stepper
        testID="budget-warn"
        label={t("company.budget.sheet.warn")}
        value={form.warn}
        onChange={form.setWarn}
        sign={signs.percent}
        error={form.warnError}
        less={{
          label: t("company.budget.sheet.warnLess", { step: WARN_STEP }),
          disabled: form.warnPercent <= 1,
          onPress: () => form.stepWarn(-WARN_STEP),
        }}
        more={{
          label: t("company.budget.sheet.warnMore", { step: WARN_STEP }),
          disabled: form.warnPercent >= 99,
          onPress: () => form.stepWarn(WARN_STEP),
        }}
      />
      {preview}
      {byModel}
      {form.saved ? (
        <View
          testID="budget-saved"
          accessibilityLiveRegion="polite"
          className="min-h-12 flex-row items-center gap-2.5 rounded-3xl bg-fill-1 py-1.5 ps-3.5 pe-2"
        >
          <View className="size-2 rounded-full bg-success" />
          <Text size="footnote" className="flex-1">
            {form.saved}
          </Text>
          <Button size="sm" busy={form.undoing} onPress={form.undo}>
            {t("company.budget.sheet.undo")}
          </Button>
        </View>
      ) : (
        <View className="gap-1">
          <Button
            testID="save-budget"
            size="lg"
            variant="primary"
            busy={form.saving}
            disabled={!form.ready}
            onPress={form.save}
          >
            {t(form.saving ? "company.budget.sheet.saving" : "company.budget.sheet.save")}
          </Button>
          {rule ? (
            <Button
              testID="remove-budget"
              size="lg"
              variant="quietDanger"
              busy={form.removing}
              disabled={form.busy}
              onPress={form.remove}
            >
              {t("company.budget.sheet.remove")}
            </Button>
          ) : null}
        </View>
      )}
    </View>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <View accessible className="flex-1">
      <Text size="caption" tone="ink-3">
        {label}
      </Text>
      <Text size="title" className="tabular-nums">
        {value}
      </Text>
    </View>
  );
}

/** What each model cost the Bot this month, then the ones a plan measures instead of a price. */
function ByModel({ spend }: { spend: BudgetState["bots"][number] }) {
  const { t } = useTranslation();
  const money = useMoney();
  const planOf = usePlanOf(spend);
  return (
    <View className="gap-1">
      <Text size="footnote" tone="ink-3" accessibilityRole="header">
        {t("company.budget.sheet.byModel")}
      </Text>
      {spend.byModel.length === 0 && spend.unpriced.length === 0 ? (
        <Text size="footnote" tone="ink-2">
          {t("company.budget.sheet.noSpend")}
        </Text>
      ) : null}
      {spend.byModel.map((row) => (
        <View key={row.model} accessible className="min-h-7 flex-row items-center gap-3">
          <Text size="footnote" className="flex-1">
            {row.model}
          </Text>
          <Text size="footnote" tone="ink-2" className="tabular-nums">
            {money(Math.round(row.spent * 100))}
          </Text>
        </View>
      ))}
      {spend.unpriced.map(({ model, service }) => {
        const plan = planOf(service);
        return (
          <View
            key={`${service}-${model}`}
            className="min-h-7 flex-row flex-wrap items-center gap-x-3"
          >
            <Text size="footnote" className="min-w-32 flex-1">
              {model}
            </Text>
            {plan ? (
              <PlanLine plan={plan.plan} restingUntil={plan.restingUntil} />
            ) : (
              <Text size="footnote" tone="ink-2">
                {t("company.budget.sheet.notCounted")}
              </Text>
            )}
          </View>
        );
      })}
      {spend.unpriced.length > 0 ? (
        <Text size="caption" tone="ink-2">
          {t("company.budget.sheet.unpricedNote")}
        </Text>
      ) : null}
    </View>
  );
}

/** The editor in a sheet, on a phone, where the list leaves no room for a panel beside it. */
export function BudgetSheet({
  open,
  onOpenChange,
  state,
  subject,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: BudgetState;
  subject: BudgetSubject;
}) {
  const title = useBudgetTitle();
  const { scope, name } = subject;
  return (
    <Sheet open={open} onClose={() => onOpenChange(false)} title={title(scope, name)}>
      <View className="px-5">
        <BudgetEditor
          key={scope.botId ?? scope.team ?? "company"}
          state={state}
          subject={subject}
          variant="sheet"
          onDone={() => onOpenChange(false)}
        />
      </View>
    </Sheet>
  );
}

/** Lets a Bot a budget stopped work again for the rest of the month. */
export function ResumeButton({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const resume = useResumeBot(botId, name);
  return (
    <Button
      testID={`resume-${botId}`}
      size="sm"
      variant="primary"
      accessibilityLabel={`${t("company.budget.resume")} ${name}`}
      busy={resume.isPending}
      onPress={() => resume.mutate()}
    >
      {t("company.budget.resume")}
    </Button>
  );
}
