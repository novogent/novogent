import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { I18nManager, View } from "react-native";

/** The quiet line over a composer that says who reads the conversation and opens more. */
export function LinePill({
  icon,
  art,
  words,
  onPress,
  testID,
}: {
  icon?: LucideIcon;
  art?: ReactNode;
  words: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <View className="items-start">
      <Pressable
        testID={testID}
        accessibilityLabel={words}
        onPress={onPress}
        className="min-h-control-md max-w-full flex-row items-center gap-2 rounded-full px-2"
      >
        {icon ? <Icon icon={icon} size={14} tone="ink-2" /> : art}
        <Text size="caption" tone="ink-2" numberOfLines={2} className="shrink">
          {words}
        </Text>
        <Icon icon={I18nManager.isRTL ? ChevronLeft : ChevronRight} size={14} tone="ink-2" />
      </Pressable>
    </View>
  );
}
