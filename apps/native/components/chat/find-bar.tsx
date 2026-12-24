import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { SearchField } from "@novogent/ui-native/components/search-field";
import { Text } from "@novogent/ui-native/components/text";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Find in chat: replaces the header while open. The keyboard's search key steps back in the chat. */
export function FindBar({
  query,
  onQuery,
  current,
  total,
  onStep,
  onClose,
}: {
  query: string;
  onQuery: (query: string) => void;
  current: number;
  total: number;
  onStep: (direction: "previous" | "next") => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="search"
      style={{ paddingTop: insets.top }}
      className="border-b border-line bg-bg"
    >
      <View className="w-full max-w-2xl self-center px-4 py-1.5">
        <View className="flex-row items-center gap-1">
          <View className="flex-1">
            <SearchField
              testID="find"
              autoFocus
              surface="ground"
              label={t("chat.find.label")}
              placeholder={t("chat.find.label")}
              value={query}
              onChange={onQuery}
              onSubmit={() => onStep("previous")}
            />
          </View>
          <Button testID="find-done" variant="quiet" onPress={onClose}>
            {t("chat.find.done")}
          </Button>
        </View>
        {query ? (
          <View className="flex-row items-center justify-end">
            <Text
              testID="find-count"
              size="footnote"
              tone="ink-2"
              accessibilityLiveRegion="polite"
              className="flex-1 ps-3 tabular-nums"
            >
              {total === 0
                ? t("chat.find.none")
                : t("chat.find.count", { current: current + 1, total })}
            </Text>
            <IconButton
              icon={ChevronUp}
              label={t("chat.find.previous")}
              disabled={total === 0}
              onPress={() => onStep("previous")}
            />
            <IconButton
              icon={ChevronDown}
              label={t("chat.find.next")}
              disabled={total === 0}
              onPress={() => onStep("next")}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}
