import type { Section } from "@novogent/api/schemas/roster";
import type { RosterRow } from "@novogent/core";
import { type BotsFilter, keepsBot, sectionFilter } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { FilterPills } from "@novogent/ui-native/components/filter-pills";
import { View } from "react-native";

/**
 * The iPad's filters over the cards: All, Working, Waiting and Idle, then one pill per section that
 * holds a Bot, each with how many of `rows` it keeps. Pressing the chosen pill again shows every Bot.
 */
export function BotFilters({
  rows,
  sections,
  value,
  onChange,
}: {
  rows: readonly RosterRow[];
  sections: readonly Section[];
  value: BotsFilter;
  onChange: (filter: BotsFilter) => void;
}) {
  const { t } = useTranslation();
  const count = (filter: BotsFilter) => rows.filter((row) => keepsBot(filter, row)).length;
  return (
    // The row of pills scrolls to the screen's edges, past the page's own margin.
    <View className="-mx-4">
      <FilterPills<BotsFilter>
        label={t("bots.filter.states")}
        value={value}
        onChange={onChange}
        options={[
          { value: "all", label: t("roster.filter.all"), count: rows.length },
          {
            value: "working",
            label: t("roster.filter.working"),
            count: count("working"),
            dot: "success",
          },
          {
            value: "waiting",
            label: t("roster.filter.waiting"),
            count: count("waiting"),
            dot: "warning",
          },
          { value: "idle", label: t("botState.idle"), count: count("idle"), dot: "quiet" },
          ...sections.map((section) => ({
            value: sectionFilter(section.id),
            label: section.name,
            count: count(sectionFilter(section.id)),
          })),
        ]}
      />
    </View>
  );
}
