import type { useTopicFilter } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { SearchField } from "@novogent/ui-native/components/search-field";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

/** The field over a long list of topics, and a line when no topic has the words. */
export function TopicFilter({
  filter,
  onSubmit,
}: {
  filter: ReturnType<typeof useTopicFilter>;
  /** The keyboard's search key. */
  onSubmit?: () => void;
}) {
  const { t } = useTranslation();
  if (!filter.offered) return null;
  return (
    <View className="gap-2">
      <SearchField
        testID="topic-filter"
        label={t("topics.filter")}
        value={filter.query}
        onChange={filter.setQuery}
        onSubmit={onSubmit}
      />
      {filter.words && filter.shown.length === 0 ? (
        <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite" className="px-3.5">
          {t("topics.noneFound", { query: filter.words })}
        </Text>
      ) : null}
    </View>
  );
}
