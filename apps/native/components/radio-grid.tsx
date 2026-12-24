import { Pressable } from "@novogent/ui-native/components/pressable";
import type { ReactNode } from "react";
import { View } from "react-native";

/**
 * One of several small pictures, such as colours or faces, wrapped into rows. `legend` names the
 * group and `label` an option whose drawing carries no words.
 */
export function RadioGrid<T extends string | number>({
  legend,
  options,
  value,
  onChange,
  render,
  label,
}: {
  legend: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  render: (option: T, selected: boolean) => ReactNode;
  label?: (option: T) => string;
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={legend}
      className="flex-row flex-wrap gap-2"
    >
      {options.map((option) => {
        const checked = option === value;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityLabel={label?.(option)}
            accessibilityState={{ checked }}
            onPress={() => onChange(option)}
            className="min-h-control-md min-w-control-md items-center justify-center rounded-full"
          >
            {render(option, checked)}
          </Pressable>
        );
      })}
    </View>
  );
}
