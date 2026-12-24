import { useOpenSheet, useSheetTurn } from "@novogent/ui-native/open-sheets";
import { type ReactNode, useEffect, useState } from "react";
import { I18nManager, Modal, Pressable, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { ScopedTheme } from "uniwind";

const SHEET = Easing.bezier(0.3, 0.7, 0, 1);
const WIDTH = 300;

/**
 * The menu over the page: the frame's black from the start edge, in the dark palette in either
 * theme. The scrim, a push back to the edge and Android's Back close it.
 */
export function SideSheet({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  const { width: screen } = useWindowDimensions();
  const width = Math.min(WIDTH, screen * 0.85);
  const still = useReducedMotion();
  const [shown, setShown] = useState(false);
  useSheetTurn(open, shown, () => setShown(true));
  useOpenSheet(shown, onClose);
  const away = useSharedValue(1);
  /** The way out: to the left, or to the right where the page is read from there. */
  const out = I18nManager.isRTL ? 1 : -1;

  useEffect(() => {
    if (!shown) return;
    away.value = withTiming(
      open ? 0 : 1,
      { duration: still ? 150 : open ? 280 : 220, easing: SHEET },
      (finished) => {
        if (finished && !open) scheduleOnRN(setShown, false);
      },
    );
  }, [open, shown, still, away]);

  const scrim = useAnimatedStyle(() => ({ opacity: 1 - away.value }));
  const panel = useAnimatedStyle(() => ({
    opacity: still ? 1 - away.value : 1,
    transform: [{ translateX: still ? 0 : out * away.value * width }],
  }));
  const push = Gesture.Pan()
    .activeOffsetX([-16, 16])
    .onUpdate((event) => {
      away.value = Math.min(1, Math.max(0, (event.translationX * out) / width));
    })
    .onEnd((event) => {
      if (away.value > 0.35 || event.velocityX * out > 700) scheduleOnRN(onClose);
      else away.value = withTiming(0, { duration: 200, easing: SHEET });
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
