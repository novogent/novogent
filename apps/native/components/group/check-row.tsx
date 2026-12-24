import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { Check } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

/** One row of a list several are picked from, with a round check at its end. */
export function CheckRow({
  art,
  name,
  lines = [],
  on,
  disabled = false,
  faded = false,
  onToggle,
  testID,
}: {
  art: ReactNode;
  name: string;
  /** What stands under the name. */
  lines?: readonly (string | null | undefined)[];
  on: boolean;
  disabled?: boolean;
  /** Draws a row that cannot be picked quieter, when no line of it says why. */
  faded?: boolean;
  onToggle: () => void;
  testID: string;
}) {
  const said = lines.filter((line): line is string => Boolean(line));
  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityLabel={[name, ...said].join(", ")}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={onToggle}
      className={`min-h-13 flex-row items-center gap-3 px-4 py-2 active:bg-fill-2 ${
        faded ? "opacity-40" : ""
      }`}
    >
      {art}
      <View className="flex-1">
        <Text strong numberOfLines={2}>
          {name}
        </Text>
        {said.map((line) => (
          <Text key={line} size="footnote" tone="ink-2" numberOfLines={3}>
            {line}
          </Text>
        ))}
      </View>
      <View
        className={`size-6 items-center justify-center rounded-full ${
          on ? "bg-accent" : "border-[1.5px] border-line-strong"
        }`}
      >
        {on ? <Icon icon={Check} size={16} tone="accent-ink" /> : null}
      </View>
    </Pressable>
  );
}
