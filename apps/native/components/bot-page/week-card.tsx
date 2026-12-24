import { useBotWeek } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

const BAR = 44;

type Week = NonNullable<ReturnType<typeof useBotWeek>>;

/**
 * The week with a Bot at a glance: how often the person wrote to it, on which days, what it cost
 * this month and the work it reached for most. Nothing at all until something happened this week.
 */
export function WeekCard({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const week = useBotWeek(botId, name);
  if (!week) return null;
  const { month } = week;
  return (
    <ListGroup
      title={t("botPage.week.title")}
      footer={month?.estimated ? t("botPage.week.estimate") : undefined}
    >
      <View testID="bot-week" className="px-4 pt-3 pb-4">
        <View className="flex-row flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <View accessible className="flex-row flex-wrap items-baseline gap-x-1.5">
            <Text size="title" className="tabular-nums">
              {week.count}
            </Text>
            <Text size="subhead" tone="ink-2">
              {week.messages}
            </Text>
          </View>
          {month ? (
            <View accessible className="items-end">
              <Text size="subhead" strong className="tabular-nums">
                {month.estimated ? `≈ ${month.amount}` : month.amount}
              </Text>
              <Text size="caption" tone="ink-2">
                {t("botPage.week.thisMonth")}
              </Text>
            </View>
          ) : null}
        </View>

        <Bars days={week.days} chart={week.chart} />

        {week.kinds.length > 0 ? (
          <View className="mt-4 gap-1.5 border-t border-line pt-3">
            <Text size="caption" tone="ink-2">
              {t("botPage.week.mostUsed")}
            </Text>
            <View className="flex-row flex-wrap gap-1.5">
              {week.kinds.map(({ kind, label, count }) => (
                <View
                  key={kind}
                  accessible
                  className="min-h-7 flex-row items-center gap-1.5 rounded-full bg-fill-2 px-2.5"
                >
                  <Text size="footnote" tone="ink-2">
                    {label}
                  </Text>
                  <Text size="footnote" className="tabular-nums">
                    {count}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </View>
    </ListGroup>
  );
}

/** Seven columns, one a day, today's in full ink. */
function Bars({ days, chart }: Pick<Week, "days" | "chart">) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={chart}
      className="mt-3 flex-row gap-2"
    >
      {days.map(({ key, letter, share, today }) => (
        <View key={key} className="flex-1 items-center gap-1.5">
          <View className="w-full items-center justify-end" style={{ height: BAR }}>
            <View
              className={`w-full max-w-6 rounded-sm ${
                !share ? "bg-fill-3" : today ? "bg-accent" : "bg-accent opacity-35"
              }`}
              style={{ height: share ? Math.max(6, Math.round(share * BAR)) : 4 }}
            />
          </View>
          <Text size="caption" strong={today} tone={today ? "ink" : "ink-2"}>
            {letter}
          </Text>
        </View>
      ))}
    </View>
  );
}
