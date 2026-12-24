import { USAGE_WINDOWS, type UsageHistory } from "@novogent/api/schemas/budget";
import { type UsageRow, useUsage, useUsageDays, useUsageWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Page } from "@novogent/ui-native/components/page";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { EmptyState, Loaded } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import { SpendBars } from "@/components/company/budget";
import { useBotNames } from "@/components/company/rule-change";
import { PlanLimits } from "@/components/settings/plan-limits";
import { back } from "@/lib/go";

/**
 * The company's usage over the last 7, 30 or 90 days (the period is in the address): the total,
 * the cost per day, and the cost and tokens per model service, model and Bot.
 */
export default function UsageRoute() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ days?: string }>();
  const days = USAGE_WINDOWS.find((window) => String(window) === params.days) ?? 30;
  const usage = useUsage(days);
  return (
    <Page
      title={t("company.usage.title")}
      intro={t("company.usage.intro")}
      onBack={() => back("/company/budget")}
    >
      {/* What is left now, which the period below does not change. */}
      <PlanLimits />
      <Segmented
        legend={t("company.usage.period")}
        value={String(days)}
        onChange={(next) => router.setParams({ days: next })}
        look="view"
        surface="ground"
        options={USAGE_WINDOWS.map((window) => ({
          value: String(window),
          label: t("company.usage.days", { count: window }),
        }))}
      />
      <Loaded query={usage} failed={t("company.usage.loadError")} rows={4}>
        {(data) => (
          <View
            testID={`usage-${data.days}`}
            accessibilityState={{ busy: usage.isPlaceholderData }}
            className="gap-6"
          >
            <Usage usage={data} />
          </View>
        )}
      </Loaded>
    </Page>
  );
}

function Usage({ usage }: { usage: UsageHistory }) {
  const { t } = useTranslation();
  const words = useUsageWords(usage, useBotNames());
  const { caption, days, top, label, ticks } = useUsageDays(usage);
  const rows = (list: readonly UsageRow[], id: string) =>
    list.map(({ key, title, subtitle, detail }) => (
      <Row
        key={`${id}-${key}`}
        testID={`${id}-${key}`}
        title={title}
        subtitle={subtitle}
        detail={detail}
      />
    ));
  const notes = [
    t("company.usage.noteDays"),
    usage.unpriced ? t("company.usage.unpriced") : null,
    words.missing,
  ].filter((note) => note !== null);

  return (
    <>
      <View className="gap-4 rounded-3xl bg-elevated p-4 shadow-card">
        <View testID="usage-total" accessible className="gap-0.5">
          <Text size="footnote" tone="ink-2">
            {t("company.usage.total")}
          </Text>
          <Text size="figure" className="font-heading tabular-nums">
            {words.total.cost}
          </Text>
          <Text size="footnote" tone="ink-2" className="tabular-nums">
            {words.total.tokens}
          </Text>
        </View>
        <View className="gap-2">
          <Text size="footnote" tone="ink-2">
            {caption}
          </Text>
          <SpendBars
            testID="usage-chart"
            days={days}
            top={top}
            label={label}
            ticks={ticks}
            height={96}
          />
        </View>
      </View>
      {words.used ? (
        <>
          <ListGroup title={t("company.usage.byService")}>
            {rows(words.services, "usage-service")}
          </ListGroup>
          <ListGroup title={t("company.usage.byModel")}>
            {rows(words.models, "usage-model")}
          </ListGroup>
          <ListGroup title={t("company.usage.byBot")}>
            {rows(words.bots, "usage-bot")}
            {rows(words.others, "usage")}
          </ListGroup>
        </>
      ) : (
        <EmptyState title={t("company.usage.empty")} />
      )}
      <View className="gap-2 px-1">
        {notes.map((note) => (
          <Text key={note} size="footnote" tone="ink-2">
            {note}
          </Text>
        ))}
      </View>
    </>
  );
}
