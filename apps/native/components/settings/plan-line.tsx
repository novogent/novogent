import type { PlanWindow } from "@novogent/api/schemas/accounts";
import { PLAN_LOW_BELOW, resetWhen } from "@novogent/core";
import { useBackAt, usePlanWords, useResetText, useWindowName } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

/** A small bar of what is left; it turns warm once the plan runs low. */
export function Gauge({
  left,
  wide = false,
  highlight = false,
}: {
  left: number;
  /** As wide as what holds it. */
  wide?: boolean;
  /** The lime, on a dark plate. */
  highlight?: boolean;
}) {
  const { t } = useTranslation();
  const fill = left < PLAN_LOW_BELOW ? "bg-warning" : highlight ? "bg-highlight" : "bg-success";
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t("accounts.plan.gauge", { left })}
      className={`h-1.5 overflow-hidden rounded-full bg-fill-3 ${wide ? "self-stretch" : "w-6"}`}
    >
      <View style={{ width: `${Math.max(4, left)}%` }} className={`h-full rounded-full ${fill}`} />
    </View>
  );
}

/** "Plenty left this week · resets Tue", "12% left · resets 5 PM", "All used", beside a gauge. */
export function PlanLine({
  plan,
  restingUntil,
}: {
  plan: PlanWindow[];
  restingUntil: Date | null;
}) {
  const { t } = useTranslation();
  const words = usePlanWords()(plan);
  const backAt = useBackAt();

  if (restingUntil)
    return (
      <Text size="footnote" tone="ink-2">
        {t("accounts.plan.resting", { time: backAt(restingUntil) })}
      </Text>
    );
  if (!words) return null;
  return (
    <View className="flex-row items-center gap-1.5">
      <Gauge left={words.left} />
      <Text size="footnote" tone="ink-2" className="shrink">
        {words.words}
      </Text>
    </View>
  );
}

/**
 * Each window of a plan ("This week", "Opus, this week", "API key quota"): what is left over a bar
 * of it, then what is used and when it starts again.
 */
export function PlanWindows({ windows }: { windows: readonly PlanWindow[] }) {
  const { t } = useTranslation();
  const resetText = useResetText();
  const now = new Date();
  const nameOf = useWindowName();
  return (
    <View className="gap-3">
      {windows.map((window, index) => (
        <View key={`${window.label}-${index}`} className="gap-1">
          <View className="flex-row items-baseline gap-2">
            <Text size="footnote" className="flex-1">
              {nameOf(window)}
            </Text>
            <Text size="footnote" strong className="tabular-nums">
              {t("accounts.window.left", { left: window.left })}
            </Text>
          </View>
          <Gauge left={window.left} wide />
          <View className="flex-row flex-wrap items-baseline justify-between gap-x-2">
            <Text size="caption" tone="ink-2" className="tabular-nums">
              {t("accounts.window.used", { used: 100 - window.left })}
            </Text>
            {window.resetsAt ? (
              <Text size="caption" tone="ink-2" className="tabular-nums">
                {sentence(resetText(resetWhen(window.resetsAt, now)))}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/** The words with their first letter in capital, since the text view has no such style. */
export const sentence = (words: string): string =>
  words.charAt(0).toLocaleUpperCase() + words.slice(1);
