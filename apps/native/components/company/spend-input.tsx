import { MOST_GROWTH } from "@novogent/ui-native/large-text";
import { Text } from "@novogent/ui-native/components/text";
import { TextInput, View } from "react-native";

/** The limit per decision in dollars, as the person types it. */
export function SpendInput({
  id,
  label,
  value,
  invalid,
  disabled = false,
  onChange,
  full = false,
}: {
  id: string;
  /** What a screen reader calls the field, with the error while there is one. */
  label: string;
  value: string;
  invalid: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
  full?: boolean;
}) {
  return (
    <View
      className={`min-h-11 flex-row items-center gap-1.5 rounded-xl border bg-fill-1 px-3.5 ${
        invalid ? "border-danger" : "border-fill-1"
      } ${full ? "w-full" : "w-33"} ${disabled ? "opacity-50" : ""}`}
    >
      <Text tone="ink-2" accessible={false} importantForAccessibility="no">
        $
      </Text>
      <TextInput
        maxFontSizeMultiplier={MOST_GROWTH}
        testID={id}
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        keyboardType="decimal-pad"
        autoComplete="off"
        value={value}
        editable={!disabled}
        onChangeText={onChange}
        className="min-h-11 flex-1 font-heading text-title text-ink tabular-nums"
      />
    </View>
  );
}
