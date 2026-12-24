import { MOST_GROWTH } from "../large-text";
import { type ComponentRef, type Ref, useState } from "react";
import { TextInput, type TextInputProps, View } from "react-native";
import { useCSSVariable } from "uniwind";

import { ONE_LINE } from "../one-line";
import { Text } from "./text";

/**
 * A text field with its label above and a line under it, which turns into the error when there is
 * one. The label names the field and the line is read after it.
 */
export function Field({
  label,
  hint,
  error,
  ref,
  multiline,
  ...props
}: Omit<TextInputProps, "className" | "style"> & {
  label: string;
  hint?: string;
  error?: string;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}) {
  const [focused, setFocused] = useState(false);
  const [placeholder, selection] = useCSSVariable(["--color-ink-3", "--color-focus-ring"]);
  const edge = error ? "border-danger" : focused ? "border-focus-ring" : "border-field-line";
  return (
    <View className="gap-1.5">
      <Text size="subhead" strong>
        {label}
      </Text>
      <TextInput
        maxFontSizeMultiplier={MOST_GROWTH}
        ref={ref}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        placeholderTextColor={String(placeholder)}
        selectionColor={String(selection)}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
        className={`rounded-lg border bg-field px-3 font-regular text-body text-ink ${edge} ${
          multiline ? "min-h-28 py-2.5" : "min-h-control-field py-2"
        }`}
        style={multiline ? undefined : ONE_LINE}
        {...props}
        onFocus={(event) => {
          setFocused(true);
          props.onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          props.onBlur?.(event);
        }}
      />
      {error ? (
        <Text
          testID="problem"
          size="footnote"
          tone="danger"
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          {error}
        </Text>
      ) : hint ? (
        <Text size="footnote" tone="ink-2">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
