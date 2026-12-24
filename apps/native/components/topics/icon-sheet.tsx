import { type IconList, maskOf } from "@novogent/api/schemas/icons";
import type { Topic } from "@novogent/api/schemas/topics";
import { useTopicIcons } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { SearchField } from "@novogent/ui-native/components/search-field";
import { Select } from "@novogent/ui-native/components/select";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { FlashList } from "@shopify/flash-list";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";

import { AppIcon } from "@/components/app-icon";

type Category = IconList[number];
type Line =
  | { kind: "head"; id: string; name: string }
  | { kind: "icons"; id: string; icons: Category["icons"] };

const ALL = "all";
/** An icon's 44 px with the gap beside it. */
const STEP = 48;

/** The set as rows of `across` icons under each category's name, so a long list draws what shows. */
function linesOf(shown: readonly Category[], across: number): Line[] {
  return shown.flatMap(({ id, name, icons }) => [
    { kind: "head" as const, id, name },
    ...Array.from({ length: Math.ceil(icons.length / across) }, (_, row) => ({
      kind: "icons" as const,
      id: `${id}-${row}`,
      icons: icons.slice(row * across, (row + 1) * across),
    })),
  ]);
}

/** A topic's icon from the whole set, by category and by words; a press gives it to the topic. */
export function TopicIcons({
  topic,
  onChoose,
}: {
  topic: Topic;
  onChoose: (icon: string) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(ALL);
  const [width, setWidth] = useState(0);
  const { list, shown, words, none } = useTopicIcons(query, category === ALL ? null : category);
  const across = Math.max(1, Math.floor(width / STEP));
  const lines = useMemo(() => linesOf(shown, across), [shown, across]);
  const current = topic.icon?.name ?? null;
  return (
    <View className="flex-1 gap-3 px-5">
      <SearchField
        label={t("topics.findIcon")}
        value={query}
        onChange={setQuery}
        onSubmit={() => {
          const first = shown[0]?.icons[0];
          if (words && first) onChoose(first.name);
        }}
      />
      <Select
        label={t("topics.iconCategory")}
        value={category}
        onChange={setCategory}
        options={[
          { value: ALL, label: t("topics.allIcons") },
          ...(list.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
        ]}
      />
      {none ? (
        <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite">
          {t("topics.noIconFound", { query: words })}
        </Text>
      ) : null}
      {list.isPending ? (
        <ListSkeleton rows={4} />
      ) : list.isError ? (
        <LoadError message={t("topics.iconsFailed")} onRetry={() => void list.refetch()} />
      ) : (
        <View className="flex-1" onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
          {width > 0 ? (
            <FlashList
              data={lines}
              extraData={current}
              keyExtractor={(line) => line.id}
              getItemType={(line) => line.kind}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) =>
                item.kind === "head" ? (
                  <Text
                    size="footnote"
                    tone="ink-2"
                    strong
                    accessibilityRole="header"
                    className="pt-3 pb-1.5"
                  >
                    {item.name}
                  </Text>
                ) : (
                  <View className="flex-row justify-between pb-1">
                    {item.icons.map(({ name, words: called, body }) => (
                      <Pressable
                        key={name}
                        testID={`icon-${name}`}
                        accessibilityRole="button"
                        accessibilityLabel={called.split(",", 1)[0]}
                        accessibilityState={{ selected: name === current }}
                        onPress={() => onChoose(name)}
                        className={`size-11 items-center justify-center rounded-lg active:bg-fill-2 ${
                          name === current ? "bg-highlight" : ""
                        }`}
                      >
                        <AppIcon
                          mask={maskOf(body)}
                          color={name === current ? "--color-highlight-ink" : "--color-ink-2"}
                        />
                      </Pressable>
                    ))}
                    {/* A short last row keeps its icons in the columns above them. */}
                    {Array.from({ length: across - item.icons.length }, (_, index) => (
                      <View key={index} className="size-11" />
                    ))}
                  </View>
                )
              }
            />
          ) : null}
        </View>
      )}
    </View>
  );
}
