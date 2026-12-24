import { Icon } from "@novogent/ui-native/components/icon";
import { Card } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import type { ReactNode } from "react";
import { I18nManager, Pressable, View } from "react-native";

interface OpenRow {
  name: string;
  title: string;
  about: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** What the icons in `trailing` say, for a screen reader. */
  notes?: readonly string[];
}

/**
 * Apps or views as rows of one card, each opening its page; beside an open one, `current` marks it
 * and the rows carry no arrow.
 */
export function OpenList({
  label,
  kind,
  rows,
  current,
  onOpen,
}: {
  label: string;
  /** Starts each row's test name. */
  kind: "app" | "view" | "ready";
  rows: readonly OpenRow[];
  current: string | null;
  onOpen: (name: string) => void;
}) {
  return (
    <View accessibilityRole="list" accessibilityLabel={label}>
      <Card>
        {rows.map(({ name, title, about, leading, trailing, notes = [] }, index) => (
          <View key={name}>
            {index > 0 ? <View className="mx-4 h-px bg-line" /> : null}
            <Pressable
              testID={`${kind}-row-${name}`}
              accessibilityRole="button"
              accessibilityLabel={[title, about, ...notes].join(", ")}
              accessibilityState={{ selected: current === name }}
              onPress={() => onOpen(name)}
              className={`min-h-14 flex-row items-center gap-3 px-4 py-3 active:bg-fill-2 ${
                current === name ? "bg-fill-1" : ""
              }`}
            >
              {leading}
              <View className="flex-1 gap-0.5">
                <Text strong numberOfLines={2}>
                  {title}
                </Text>
                <Text size="footnote" tone="ink-2" numberOfLines={2}>
                  {about}
                </Text>
              </View>
              {trailing}
              {current === null ? (
                <Icon icon={I18nManager.isRTL ? ChevronLeft : ChevronRight} tone="ink-3" />
              ) : null}
            </Pressable>
          </View>
        ))}
      </Card>
    </View>
  );
}
