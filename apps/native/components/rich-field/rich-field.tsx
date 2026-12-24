import { MOST_GROWTH } from "@novogent/ui-native/large-text";
import { type ComponentRef, type Ref, useImperativeHandle, useRef } from "react";
import { Text, TextInput } from "react-native";
import { useCSSVariable } from "uniwind";

/** A run of the text drawn apart, such as a mention or the name of an attached file. */
export interface Tint {
  start: number;
  end: number;
  hue?: number;
}

export interface RichFieldHandle {
  /** Opens the keyboard, with the caret at `at` or where it was. */
  focus: (at?: number) => void;
}

export interface RichFieldProps {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string, caret: number) => void;
  onCaret?: (caret: number) => void;
  placeholder?: string;
  tints?: (text: string) => Tint[];
  /** Hears whether the text takes more than one line. */
  onTall?: (tall: boolean) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  ref?: Ref<RichFieldHandle>;
}

const LINE = 24;
const MOST_LINES = 8;

/** Where one edit left the caret: the end of what `after` has and `before` had not. */
function caretAfter(before: string, after: string): number {
  let same = 0;
  while (
    same < before.length &&
    same < after.length &&
    before[before.length - 1 - same] === after[after.length - 1 - same]
  )
    same += 1;
  return after.length - same;
}

/**
 * The message box: it grows with its text to eight lines, then scrolls. The text is the Markdown the
 * server takes, with mentions and file links written out in it, and `tints` sets those apart.
 */
export function RichField({
  id,
  label,
  value,
  onChange,
  onCaret,
  placeholder,
  tints,
  onTall,
  onFocus,
  onBlur,
  ref,
}: RichFieldProps) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [quiet, selection] = useCSSVariable(["--color-ink-3", "--color-focus-ring"]);
  useImperativeHandle(ref, () => ({
    focus: (at) => {
      input.current?.focus();
      if (at !== undefined) input.current?.setSelection(at, at);
    },
  }));
  const marks = (tints?.(value) ?? []).toSorted((a, b) => a.start - b.start);
  const parts = marks.flatMap((mark, index) => {
    const from = index === 0 ? 0 : (marks[index - 1]?.end ?? 0);
    return [
      { key: `plain-${index}`, text: value.slice(from, mark.start), marked: false },
      { key: `mark-${index}`, text: value.slice(mark.start, mark.end), marked: true },
    ];
  });
  const last = marks.at(-1)?.end ?? 0;
  return (
    <TextInput
      maxFontSizeMultiplier={MOST_GROWTH}
      ref={input}
      testID={id}
      accessibilityLabel={label}
      placeholder={placeholder}
      placeholderTextColor={String(quiet)}
      selectionColor={String(selection)}
      multiline
      onChangeText={(next) => onChange(next, caretAfter(value, next))}
      onSelectionChange={({ nativeEvent }) => onCaret?.(nativeEvent.selection.start)}
      onContentSizeChange={({ nativeEvent }) =>
        onTall?.(nativeEvent.contentSize.height > LINE * 1.5)
      }
      onFocus={onFocus}
      onBlur={onBlur}
      textAlignVertical="top"
      style={{ maxHeight: LINE * MOST_LINES }}
      className="font-regular text-body text-ink"
    >
      {parts.map(({ key, text, marked }) => (
        <Text key={key} className={marked ? "font-strong text-ink" : "font-regular text-ink"}>
          {text}
        </Text>
      ))}
      <Text className="font-regular text-ink">{value.slice(last)}</Text>
    </TextInput>
  );
}
