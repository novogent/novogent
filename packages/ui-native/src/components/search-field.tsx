import { MOST_GROWTH } from "../large-text";
import { Search } from "lucide-react-native";
import type { ComponentRef, ReactNode, Ref } from "react";
import { TextInput, View } from "react-native";
import { useCSSVariable } from "uniwind";

import { ONE_LINE } from "../one-line";
import { Icon } from "./icon";

/**
 * The search pill: a magnifier, the words and an optional `end`, such as a button. It is white on
 * the page's ground and grey on a card or a sheet. The keyboard's search key calls `onSubmit`.
 */
export function SearchField({
  label,
  placeholder = label,
  value,
  onChange,
  onSubmit,
  surface = "card",
  end,
  autoFocus,
  ref,
  testID,
}: {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  /** What the field stands on. */
  surface?: "card" | "ground";
  end?: ReactNode;
  autoFocus?: boolean;
  ref?: Ref<ComponentRef<typeof TextInput>>;
  testID?: string;
}) {
  const [quiet, selection] = useCSSVariable(["--color-ink-3", "--color-focus-ring"]);
  return (
    <View
      accessibilityRole="search"
      className={`flex-row items-center gap-2 rounded-full ps-3.5 pe-3 ${
        surface === "ground" ? "bg-elevated shadow-card" : "bg-fill-1"
      }`}
    >
      <Icon icon={Search} tone="ink-3" />
      <TextInput
        maxFontSizeMultiplier={MOST_GROWTH}
        ref={ref}
        testID={testID}
        accessibilityLabel={label}
        placeholder={placeholder}
        placeholderTextColor={String(quiet)}
        selectionColor={String(selection)}
        value={value}
        onChangeText={onChange}
        onSubmitEditing={onSubmit}
        autoFocus={autoFocus}
        autoCorrect={false}
        autoCapitalize="none"
        clearButtonMode="while-editing"
        returnKeyType="search"
        style={ONE_LINE}
        className="min-h-control-md flex-1 font-regular text-body text-ink"
      />
      {end}
    </View>
  );
}
