import { useCompanySummary } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { I18nManager, View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { useShell } from "@/components/shell/shell-context";
import { go, type Path } from "@/lib/go";

import { BudgetMeter, useMoney, useMonthName } from "./budget";
import { useBotNames } from "./rule-change";

/** The disc with a chevron that ends a card which opens its page. */
export function OpensDisc() {
  return (
    <View className="size-8 items-center justify-center rounded-full bg-fill-1">
      <Icon icon={I18nManager.isRTL ? ChevronLeft : ChevronRight} size={16} />
    </View>
  );
}

/** The spend against the budget: the figure, the lime meter with its warning tick and the shares. */
function BudgetFigure({ data }: { data: ReturnType<typeof useCompanySummary> }) {
  const { t } = useTranslation();
  const money = useMoney();
  const { standing, rule } = data;
  return (
    <>
      <View className="flex-row flex-wrap items-baseline gap-x-1.5">
        {standing ? (
          <Text size="figure" className="font-heading tabular-nums">
            {money(standing.spentCents)}
          </Text>
        ) : (
          <View className="my-1.5 h-8 w-32 rounded-md bg-fill-2" />
        )}
        {rule ? (
          <Text size="title" tone="ink-3" className="tabular-nums">
            {t("company.summary.limit", { limit: money(rule.limitCents) })}
          </Text>
        ) : null}
      </View>
      {rule && standing?.share != null ? (
        <View className="mt-2.5 gap-2">
          <BudgetMeter share={standing.share} warnPercent={rule.warnPercent} size="lg" />
          <View className="flex-row flex-wrap justify-between gap-x-3">
            <Text size="footnote" tone="ink-2" className="tabular-nums">
              {t("company.summary.spent", { percent: Math.round(standing.share * 100) })}
            </Text>
            <Text size="footnote" tone="ink-2" className="tabular-nums">
              {t("company.summary.warnsAt", { percent: rule.warnPercent })}
            </Text>
          </View>
        </View>
      ) : data.budget.data ? (
        <Text size="footnote" tone="ink-2">
          {t("company.summary.noBudget")}
        </Text>
      ) : null}
    </>
  );
}

/** One count under the spend: the figure, what it counts beside it, opening its page. */
function Figure({
  testID,
  to,
  value,
  children,
}: {
  testID: string;
  to: Path;
  value: number | undefined;
  children: string;
}) {
  return (
    <View className="min-w-32 flex-1">
      <Pressable
        testID={testID}
        accessibilityRole="link"
        accessibilityLabel={value === undefined ? children : `${value} ${children}`}
        onPress={() => go(to)}
        className="min-h-16 flex-row items-center gap-2.5"
      >
        {value === undefined ? (
          <View className="size-8 rounded-md bg-fill-2" />
        ) : (
          <Text size="large" className="tabular-nums">
            {value}
          </Text>
        )}
        <Text size="footnote" tone="ink-2" className="shrink">
          {children}
        </Text>
      </Pressable>
    </View>
  );
}

/**
 * The month at the head of the Company page on a phone, on one card: the company's spend against
 * its budget with the share it warns at, then the decisions waiting for a person and the open goals
 * with how many rose since last week. Each part opens its page.
 */
export function CompanySummary() {
  const { t } = useTranslation();
  const data = useCompanySummary();
  const month = useMonthName(data.budget.data?.month);
  const waiting = data.pending?.length;
  const count = data.open?.length;
  return (
    <View testID="company-summary" className="rounded-3xl bg-elevated px-4 pt-4 shadow-card">
      <Pressable
        testID="company-summary-budget"
        accessibilityRole="link"
        onPress={() => go("/company/budget")}
      >
        <View className="mb-0.5 flex-row items-baseline justify-between gap-3">
          <Text size="footnote" tone="ink-2" className="shrink">
            {month ? t("company.summary.soFar", { month }) : t("company.summary.label")}
          </Text>
          <Text size="footnote" tone="ink-3">
            {t("company.budgetRow")}
          </Text>
        </View>
        <BudgetFigure data={data} />
      </Pressable>
      <View className="mt-3.5 h-px bg-line" />
      <View className="flex-row flex-wrap gap-x-4">
        <Figure testID="company-summary-decisions" to="/company/decisions" value={waiting}>
          {t("company.summary.decisions", { count: waiting ?? 0 })}
        </Figure>
        <Figure testID="company-summary-goals" to="/company/goals" value={count}>
          {data.rising > 0
            ? t("company.summary.goalsRising", { count: count ?? 0, rising: data.rising })
            : t("company.summary.goals", { count: count ?? 0 })}
        </Figure>
      </View>
    </View>
  );
}

/**
 * The month's spend on an iPad, on its own card: the figure against the budget with the share it
 * tells everyone at, then the Bot that spent the most. The card opens the Budget page.
 */
export function SpendCard() {
  const { t } = useTranslation();
  const money = useMoney();
  const botName = useBotNames();
  const { roster } = useShell();
  const data = useCompanySummary();
  const month = useMonthName(data.budget.data?.month);
  const { top } = data;
  const bot = top ? roster.rows.find((row) => row.id === top.botId)?.bot : undefined;
  return (
    <Pressable
      testID="company-spend"
      accessibilityRole="link"
      onPress={() => go("/company/budget")}
      className="rounded-3xl bg-elevated px-4.5 pt-4 pb-3.5 shadow-card"
    >
      <View className="mb-1.5 flex-row items-center gap-2.5">
        <Text size="title" className="flex-1">
          {month ? t("company.summary.monthSpend", { month }) : t("company.summary.label")}
        </Text>
        <OpensDisc />
      </View>
      <BudgetFigure data={data} />
      {top ? (
        <View className="mt-3 gap-3">
          <View className="h-px bg-line" />
          <View className="flex-row items-center gap-2.5">
            <BotFace botId={top.botId} hue={bot ? hueForBot(bot) : undefined} size={24} />
            <Text size="subhead" tone="ink-2" className="flex-1">
              {t("company.summary.topSpender", { bot: botName(top.botId) })}
            </Text>
            <Text size="title" className="tabular-nums">
              {money(Math.round(top.spent * 100))}
            </Text>
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}
