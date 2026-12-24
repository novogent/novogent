import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

/** How many: lime while it is the person's to act on, quiet grey for one that only informs. */
export function CountPill({ count, quiet = false }: { count: number; quiet?: boolean }) {
  if (count === 0) return null;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={`h-5 min-w-5 items-center justify-center rounded-full px-1.5 ${quiet ? "bg-fill-3" : "bg-highlight"}`}
    >
      <Text
        size="caption"
        strong
        tone={quiet ? "ink-2" : "highlight-ink"}
        className="tabular-nums"
        maxFontSizeMultiplier={1.3}
      >
        {count > 99 ? "99+" : String(count)}
      </Text>
    </View>
  );
}
