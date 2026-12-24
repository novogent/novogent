import { type ReactNode, useEffect } from "react";
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { View } from "react-native";

const OUT = Easing.bezier(0.2, 0.8, 0.2, 1);
/** Goes a little past its place and comes back, as a face that lands. */
const SPRING = Easing.bezier(0.3, 1.35, 0.6, 1);

const KINDS = {
  /** Faces gathering or arriving, each from its own point. */
  gather: { duration: 900, easing: SPRING, y: 0, scale: 0.8 },
  rise: { duration: 600, easing: OUT, y: 14, scale: 1 },
  land: { duration: 700, easing: SPRING, y: 12, scale: 0.8 },
} as const;

/**
 * Something of the welcome coming into its place, once. `settled` puts it there at once, as a tap
 * does; under reduced motion it is there from the start.
 */
export function Moment({
  kind = "rise",
  delay = 0,
  settled = false,
  x = 0,
  y,
  className,
  children,
}: {
  kind?: keyof typeof KINDS;
  delay?: number;
  settled?: boolean;
  /** Where it comes from, in points from its place. */
  x?: number;
  y?: number;
  className?: string;
  children: ReactNode;
}) {
  const still = useReducedMotion() || settled;
  const { duration, easing, scale, y: below } = KINDS[kind];
  const from = y ?? below;
  const there = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    there.set(still ? 1 : withDelay(delay, withTiming(1, { duration, easing })));
  }, [there, still, delay, duration, easing]);
  const style = useAnimatedStyle(() => {
    const away = 1 - there.get();
    return {
      opacity: Math.min(1, Math.max(0, there.get())),
      transform: [
        { translateX: x * away },
        { translateY: from * away },
        { scale: 1 - (1 - scale) * away },
      ],
    };
  });
  return (
    <Animated.View style={style} className={className}>
      {children}
    </Animated.View>
  );
}

/** Two ripples around a face that just arrived; none under reduced motion. */
export function Bloom({ delay = 0 }: { delay?: number }) {
  if (useReducedMotion()) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="absolute inset-0"
    >
      <Ring delay={delay} />
      <Ring delay={delay + 240} />
    </View>
  );
}

function Ring({ delay }: { delay: number }) {
  const run = useSharedValue(0);
  useEffect(() => {
    run.set(withDelay(delay, withTiming(1, { duration: 1200, easing: OUT })));
  }, [run, delay]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(run.get(), [0, 0.1, 1], [0, 0.6, 0]),
    transform: [{ scale: interpolate(run.get(), [0, 1], [0.95, 1.8]) }],
  }));
  return (
    <Animated.View style={style} className="absolute inset-0 rounded-full border-2 border-accent" />
  );
}
