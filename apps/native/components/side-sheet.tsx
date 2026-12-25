import { useOpenSheet, useSheetTurn } from "@novogent/ui-native/open-sheets";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { I18nManager, Modal, Platform, Pressable, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { ScopedTheme } from "uniwind";

const SHEET = Easing.bezier(0.3, 0.7, 0, 1);
const WIDTH = 300;
/** Where a pull begins. Android's own Back takes the outer part of the edge, so it reaches further. */
const EDGE = Platform.OS === "ios" ? 40 : 48;

const useSideWidth = () => Math.min(WIDTH, useWindowDimensions().width * 0.85);
/** The way out: to the left, or to the right where the page is read from there. */
const wayOut = () => (I18nManager.isRTL ? 1 : -1);

/** Where the menu stands, shared by the menu and the page whose edge pulls it out. */
export interface SidePull {
  /** 0 is open, 1 is out of sight. */
  away: SharedValue<number>;
  /** A finger is pulling it, so nothing else moves it. */
  held: SharedValue<boolean>;
}

export function useSidePull(): SidePull {
  const away = useSharedValue(1);
  const held = useSharedValue(false);
  return useMemo(() => ({ away, held }), [away, held]);
}

/** A page whose start edge pulls the menu out under the finger. */
export function SideEdge({
  pull: { away, held },
  onOpen,
  onClose,
  children,
}: {
  pull: SidePull;
  onOpen: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const width = useSideWidth();
  const out = wayOut();
  const drag = Gesture.Pan()
    .hitSlop(out < 0 ? { left: 0, width: EDGE } : { right: 0, width: EDGE })
    .activeOffsetX(-10 * out)
    .failOffsetY([-12, 12])
    .onStart(() => {
      held.set(true);
      scheduleOnRN(onOpen);
    })
    .onUpdate((event) => {
      if (held.get()) away.set(Math.min(1, Math.max(0, 1 + (event.translationX * out) / width)));
    })
    .onFinalize((event) => {
      if (!held.get()) return;
      held.set(false);
      const speed = -event.velocityX * out;
      const opens = speed > 500 || (away.get() < 0.6 && speed > -500);
      away.set(withTiming(opens ? 0 : 1, { duration: 200, easing: SHEET }));
      if (!opens) scheduleOnRN(onClose);
    });
  return (
    <GestureDetector gesture={drag}>
      <View className="flex-1">{children}</View>
    </GestureDetector>
  );
}

/**
 * The menu over the page: the frame's black from the start edge, in the dark palette in either
 * theme. The scrim, a push back to the edge and Android's Back close it.
 */
export function SideSheet({
  open,
  onClose,
  label,
  pull: { away, held },
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  pull: SidePull;
  children: ReactNode;
}) {
  const width = useSideWidth();
  const still = useReducedMotion();
  const [shown, setShown] = useState(false);
  useSheetTurn(open, shown, () => setShown(true));
  useOpenSheet(shown, onClose);
  const out = wayOut();

  useEffect(() => {
    if (!shown || (open && held.get())) return;
    away.set(
      withTiming(
        open ? 0 : 1,
        { duration: still ? 150 : open ? 280 : 220, easing: SHEET },
        (finished) => {
          if (finished && !open) scheduleOnRN(setShown, false);
        },
      ),
    );
  }, [open, shown, still, away, held]);

  const scrim = useAnimatedStyle(() => ({ opacity: 1 - away.get() }));
  const panel = useAnimatedStyle(() => ({
    opacity: still ? 1 - away.get() : 1,
    transform: [{ translateX: still ? 0 : out * away.get() * width }],
  }));
  const push = Gesture.Pan()
    .activeOffsetX([-16, 16])
    .onUpdate((event) => {
      away.set(Math.min(1, Math.max(0, (event.translationX * out) / width)));
    })
    .onEnd((event) => {
      if (away.get() > 0.35 || event.velocityX * out > 700) scheduleOnRN(onClose);
      else away.set(withTiming(0, { duration: 200, easing: SHEET }));
    });

  return (
    <Modal
      visible={shown}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={scrim} className="absolute inset-0 bg-scrim">
          <Pressable accessible={false} onPress={onClose} className="flex-1" />
        </Animated.View>
        <GestureDetector gesture={push}>
          <Animated.View
            accessibilityViewIsModal
            accessibilityLabel={label}
            onAccessibilityEscape={onClose}
            style={[{ width }, panel]}
            className="absolute inset-y-0 start-0"
          >
            <ScopedTheme theme="dark">
              <View className="flex-1 rounded-e-3xl bg-frame">{children}</View>
            </ScopedTheme>
          </Animated.View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  );
}
