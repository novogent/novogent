import type { DecisionView } from "@novogent/api/schemas/company";
import {
  useNamesOfBots,
  useRuleChangeText,
  useRulePlaceOf,
  useTeamNameOf,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { useShell } from "@/components/shell/shell-context";

/** Each Bot's name and machine by company ID, from the roster until the list loads. */
export const useBotNames = () => useNamesOfBots(useShell().roster.rows);

/** A team by its lead's name. */
export const useTeamName = () => useTeamNameOf(useBotNames());

/** Whom a rule is for, as its lists, its sheet and its decision name it. */
export const useRulePlace = () => useRulePlaceOf(useBotNames());

/** A changed or proposed rule as whoever answers for it reads it: whom it is for and both texts. */
export function RuleChangeText({ view }: { view: DecisionView }) {
  const { t } = useTranslation();
  const change = useRuleChangeText(view, useBotNames());
  if (!change) return null;
  return (
    <View testID={`rule-change-${change.kind}`} className="gap-2">
      <Text size="footnote" tone="ink-2">
        {change.place}
      </Text>
      <View className="rounded-2xl bg-fill-1 px-4 py-0.5">
        {change.sides.map(({ side, label, text }, index) => (
          <View key={side} className={`gap-0.5 py-2.5 ${index > 0 ? "border-t border-line" : ""}`}>
            <Text size="caption" tone="ink-2">
              {label}
            </Text>
            {text ? (
              <>
                <Text size="subhead" strong tone={side === "before" ? "ink-2" : "ink"} selectable>
                  {text.title}
                </Text>
                {text.readWhen ? (
                  <Text size="footnote" tone="ink-2" selectable>
                    {t("rules.decision.readWhen", { when: text.readWhen })}
                  </Text>
                ) : null}
                <Text size="subhead" tone={side === "before" ? "ink-2" : "ink"} selectable>
                  {text.text}
                </Text>
              </>
            ) : (
              <Text size="subhead" tone="ink-2">
                {t("rules.decision.none")}
              </Text>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}
