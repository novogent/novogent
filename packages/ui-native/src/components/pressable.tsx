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
      style={fill ? { flexGrow: 1 } : undefined}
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
      <Animated.View style={style} className={fill ? `grow ${className ?? ""}` : className}>
        {children}
      </Animated.View>
    </NativePressable>
  );
}
