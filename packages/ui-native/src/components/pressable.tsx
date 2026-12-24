import type { ReactNode } from "react";
import { Pressable as NativePressable, type PressableProps } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

/**
 * A surface that answers a finger at once: it shrinks to 0.97 in 90 ms and springs back, or only
 * fades where the person asked for less motion.
 *
 * The classes style the part that shrinks, inside the box that takes the touch. `flex-1` holds for
 * both: on the inner part alone it leaves a row's text no width.
 */
export function Pressable({
  children,
  className,
  disabled,
  fill = false,
  ...props
}: Omit<PressableProps, "children" | "style"> & {
  children: ReactNode;
  className?: string;
  /** Takes the height its place has, as a card does beside a taller one. */
  fill?: boolean;
}) {
  const names = className?.split(/\s+/) ?? [];
  const wide = names.includes("flex-1");
  const look = names.filter((name) => name !== "flex-1").join(" ");
  const still = useReducedMotion();
  const pressed = useSharedValue(0);
  const style = useAnimatedStyle(() => ({
    opacity: disabled ? 0.5 : still ? 1 - pressed.value * 0.3 : 1,
    transform: [{ scale: still ? 1 : 1 - pressed.value * 0.03 }],
  }));
  return (
    <NativePressable
      accessibilityRole="button"
      disabled={disabled}
      style={wide ? { flex: 1 } : fill ? { flexGrow: 1 } : undefined}
      {...props}
      onPressIn={(event) => {
        pressed.value = withTiming(1, { duration: 90 });
        props.onPressIn?.(event);
      }}
      onPressOut={(event) => {
        pressed.value = withSpring(0, { duration: 350, dampingRatio: 1 });
        props.onPressOut?.(event);
      }}
    >
      <Animated.View style={style} className={fill || wide ? `grow ${look}` : look}>
        {children}
      </Animated.View>
    </NativePressable>
  );
}
