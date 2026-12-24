import { useState } from "react";
import { I18nManager, Pressable, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, withTiming } from "react-native-reanimated";

import { useLargeText } from "../large-text";
import { Text } from "./text";

/**
 * Two to five choices on a round track whose pill slides to the chosen one. A value the person picks
 * is the ink pill (`look="choice"`); a switch between views of one page is a raised white one.
 */
export function Segmented<T extends string>({
  legend,
  value,
  options,
  onChange,
  look = "choice",
  surface = "card",
}: {
  /** What is chosen, as a screen reader names the group. */
  legend: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  look?: "choice" | "view";
  /** What the track stands on: a card's white, or the page's grey ground. */
  surface?: "card" | "ground";
}) {
  const [width, setWidth] = useState(0);
  const still = useReducedMotion();
  const large = useLargeText();
  const choice = look === "choice";
  const index = options.findIndex((option) => option.value === value);
  const inset = choice ? 0 : 3;
  const step = (width - inset * 2) / options.length;
  const x = step * index * (I18nManager.isRTL ? -1 : 1);
  const pill = useAnimatedStyle(() => ({
    transform: [{ translateX: still ? x : withTiming(x, { duration: 280 }) }],
  }));
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={legend}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      className={`${large ? "self-stretch rounded-3xl" : "flex-row rounded-full"} ${choice ? "" : "p-0.75"} ${
        !choice ? "bg-fill-2" : surface === "ground" ? "bg-elevated" : "bg-fill-1"
      }`}
    >
      {index >= 0 && width > 0 && !large ? (
        <Animated.View
          style={[{ width: step }, pill]}
          className={`absolute rounded-full ${
            choice
              ? "inset-y-0 start-0 bg-accent"
              : "inset-y-0.75 start-0.75 bg-elevated shadow-float"
          }`}
        />
      ) : null}
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked }}
            hitSlop={{ top: inset, bottom: inset }}
            onPress={() => onChange(option.value)}
            className={`min-h-control-md items-center justify-center px-2 py-1 ${
              !large
                ? "flex-1"
                : !checked
                  ? "rounded-3xl"
                  : choice
                    ? "rounded-3xl bg-accent"
                    : "rounded-3xl bg-elevated shadow-float"
            }`}
          >
            <Text
              size="footnote"
              strong
              tone={!checked ? "ink-2" : choice ? "accent-ink" : "ink"}
              className="text-center"
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
