import { useState } from "react";
import { I18nManager, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { scheduleOnRN } from "react-native-worklets";

import { Text } from "./text";

const THUMB = 27;

/**
 * A number picked by dragging, where seeing the result matters more than the figure: its name and
 * value over a round track filled in the ink. `format` writes the value for the eye and for a screen
 * reader, which moves it a tenth of the way at a time.
 */
export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  format = String,
  onChange,
  testID,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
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
  const nudge = (steps: number) => onChange(near(value + Math.max(step, (max - min) / 10) * steps));
  const drag = Gesture.Pan()
    // A finger that goes up or down scrolls the page the slider stands on.
    .activeOffsetX([-6, 6])
    .failOffsetY([-10, 10])
    .onUpdate((event) => scheduleOnRN(move, event.x))
    .onEnd((event) => scheduleOnRN(move, event.x));
  const tap = Gesture.Tap().onEnd((event) => scheduleOnRN(move, event.x));

  return (
    <View>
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
      <GestureDetector gesture={Gesture.Race(drag, tap)}>
        <View
          testID={testID}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ text: format(value) }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={({ nativeEvent }) =>
            nudge(nativeEvent.actionName === "increment" ? 1 : -1)
          }
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          className="h-control-md justify-center"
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
    </View>
  );
}
