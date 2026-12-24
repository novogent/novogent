import { Card } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

/**
 * One choice of a few, each a row with its words and a line on what it does. A `disabled` choice
 * stays listed; its `note` says why, or anything else the person should know about it.
 */
export function ChoiceList<T extends string>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: T;
  options: readonly {
    value: T;
    label: string;
    hint: string;
    disabled?: boolean;
    note?: ReactNode;
  }[];
  onChange: (value: T) => void;
}) {
  return (
    <View className="gap-1.5">
      <Text size="footnote" tone="ink-2" strong className="px-1">
        {legend}
      </Text>
      <Card>
        <View accessibilityRole="radiogroup" accessibilityLabel={legend}>
          {options.map((option) => {
            const checked = option.value === value;
            return (
              <View key={option.value}>
                <Pressable
                  testID={`choice-${option.value}`}
                  accessibilityRole="radio"
                  accessibilityLabel={`${option.label}, ${option.hint}`}
                  accessibilityState={{ checked, disabled: option.disabled ?? false }}
                  disabled={option.disabled}
                  onPress={() => onChange(option.value)}
                  className={`min-h-13 flex-row items-start gap-3 px-4 py-3 active:bg-fill-2 ${
                    option.disabled ? "opacity-50" : ""
                  }`}
                >
                  <View
                    className={`mt-0.5 size-5 items-center justify-center rounded-full ${
                      checked ? "bg-accent" : "border-[1.5px] border-line-strong"
                    }`}
                  >
                    {checked ? <View className="size-2 rounded-full bg-accent-ink" /> : null}
                  </View>
                  <View className="flex-1">
                    <Text>{option.label}</Text>
                    <Text size="footnote" tone="ink-2">
                      {option.hint}
                    </Text>
                  </View>
                </Pressable>
                {option.note ? (
                  <View className="ms-12 me-4 pb-3">
                    {typeof option.note === "string" ? (
                      <Text size="footnote">{option.note}</Text>
                    ) : (
                      option.note
                    )}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </Card>
    </View>
  );
}
