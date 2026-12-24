import { type ReactNode, useState } from "react";
import { I18nManager, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { scheduleOnRN } from "react-native-worklets";

import { Text } from "./text";

const THUMB = 27;

/**
 * A number picked by dragging, where seeing the result matters more than the figure: its name and
 * value over a round track filled in the ink. `format` writes the value for the eye and for a screen
 * reader, which moves it a tenth of the way at a time. With `ends`, a picture of the least and of the
 * most, it is one line inside a row that already names it.
 */
export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  format = String,
  onChange,
  onCommit,
  ends,
  disabled = false,
  testID,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
  /** The value a drag ends on, and each step of a screen reader. */
  onCommit?: (value: number) => void;
  ends?: readonly [least: ReactNode, most: ReactNode];
  disabled?: boolean;
  testID?: string;
}) {
  const [width, setWidth] = useState(0);
  const room = Math.max(1, width - THUMB);
  const share = Math.min(1, Math.max(0, (value - min) / (max - min)));
  const near = (wanted: number) => {
    const stepped = min + Math.round((wanted - min) / step) * step;
    // A step such as 0.05 adds up to 0.15000000000000002 without this.
    return Number(Math.min(max, Math.max(min, stepped)).toFixed(4));
  };
  const at = (x: number) => {
    const along = (x - THUMB / 2) / room;
    return near(min + (I18nManager.isRTL ? 1 - along : along) * (max - min));
  };
  const move = (x: number) => {
    const next = at(x);
    if (next !== value) onChange(next);
  };
  const end = (x: number) => {
    move(x);
    onCommit?.(at(x));
  };
  const nudge = (steps: number) => {
    const next = near(value + Math.max(step, (max - min) / 10) * steps);
    onChange(next);
    onCommit?.(next);
  };
  const drag = Gesture.Pan()
    .enabled(!disabled)
    // A finger that goes up or down scrolls the page the slider stands on.
    .activeOffsetX([-6, 6])
    .failOffsetY([-10, 10])
    .onUpdate((event) => scheduleOnRN(move, event.x))
    .onEnd((event) => scheduleOnRN(end, event.x));
  const tap = Gesture.Tap()
    .enabled(!disabled)
    .onEnd((event) => scheduleOnRN(end, event.x));

  const track = (
    <GestureDetector gesture={Gesture.Race(drag, tap)}>
      <View
        testID={testID}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: format(value) }}
        accessibilityState={{ disabled }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (disabled) return;
          nudge(nativeEvent.actionName === "increment" ? 1 : -1);
        }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        className={`h-control-md justify-center ${ends ? "flex-1" : ""}`}
      >
        <View className="h-1.5 overflow-hidden rounded-full bg-fill-3">
          <View
            style={{ width: share * room + THUMB / 2 }}
            className="h-full rounded-full bg-accent"
          />
        </View>
        <View
          style={{ start: share * room, width: THUMB, height: THUMB }}
          className="absolute rounded-full border border-line bg-elevated shadow-float dark:bg-accent"
        />
      </View>
    </GestureDetector>
  );
  if (ends)
    return (
      <View className={`flex-row items-center gap-2.5 ${disabled ? "opacity-50" : ""}`}>
        {ends[0]}
        {track}
        {ends[1]}
      </View>
    );
  return (
    <View className={disabled ? "opacity-50" : ""}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="flex-row items-baseline justify-between gap-3"
      >
        <Text size="subhead" className="shrink">
          {label}
        </Text>
        <Text size="footnote" tone="ink-2" className="tabular-nums">
          {format(value)}
        </Text>
      </View>
      {track}
    </View>
  );
}
