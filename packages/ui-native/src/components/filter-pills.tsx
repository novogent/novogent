import { ScrollView, View } from "react-native";

import { Pressable } from "./pressable";
import { Text } from "./text";

const DOT = {
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  quiet: "bg-ink-3",
} as const;

/**
 * Filters over a list as a row of pills, one chosen, each with a count and a status dot when it has
 * them. Pressing the chosen pill again chooses the first, which shows everything, unless `reset` is
 * off because no option does.
 */
export function FilterPills<T extends string>({
  label,
  value,
  options,
  onChange,
  surface = "ground",
  reset = true,
}: {
  /** What is filtered, as a screen reader names the group. */
  label: string;
  value: T;
  options: readonly { value: T; label: string; count?: number; dot?: keyof typeof DOT }[];
  onChange: (value: T) => void;
  /** What the pills stand on: the page's grey ground, or a card's white. */
  surface?: "ground" | "card";
  reset?: boolean;
}) {
  const first = options[0]?.value;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={label}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
    >
      {options.map((option) => {
        const chosen = option.value === value;
        return (
          <Pressable
            key={option.value}
            testID={`filter-${option.value}`}
            hitSlop={{ top: 4, bottom: 4 }}
            accessibilityState={{ selected: chosen }}
            accessibilityLabel={[option.label, option.count]
              .filter((part) => part !== undefined)
              .join(", ")}
            onPress={() => onChange(chosen && reset && first !== undefined ? first : option.value)}
            className={`min-h-9 flex-row items-center gap-2 rounded-full px-3.5 ${chosen ? "bg-accent" : surface === "card" ? "bg-fill-1" : "bg-elevated"}`}
          >
            {option.dot ? <View className={`size-2 rounded-full ${DOT[option.dot]}`} /> : null}
            <Text size="footnote" strong tone={chosen ? "accent-ink" : "ink"}>
              {option.label}
            </Text>
            {option.count === undefined ? null : (
              <Text
                size="footnote"
                tone={chosen ? "accent-ink" : "ink-2"}
                className="tabular-nums opacity-70"
              >
                {option.count}
              </Text>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
