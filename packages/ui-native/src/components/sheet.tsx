import { useTranslation } from "@novogent/i18n";
import { X } from "lucide-react-native";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { Modal, Platform, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { useOpenSheet, useSheetTurn } from "../open-sheets";
import { IconButton } from "./button";
import { Text } from "./text";
import { SheetToast } from "./toast";

const SHEET = Easing.bezier(0.3, 0.7, 0, 1);
/** How far, or how fast, a finger pulls the sheet down before it closes. */
const FAR = 120;
const FAST = 800;

/**
 * What a control opens from the bottom of the screen: its title, a close button and its content,
 * which scrolls when it is taller than the screen. The scrim, a pull on its head and Android's Back
 * close it. On an iPad it stands in the middle at the width of a phone.
 */
export function Sheet({
  open,
  onClose,
  title,
  action,
  fills = false,
  onGone,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  /** Runs once the sheet has left. Until then iOS shows no other sheet, picker or page over it. */
  onGone?: () => void;
  title: string;
  /** A button beside the title. */
  action?: ReactNode;
  /** The sheet is as tall as the screen allows, and its content scrolls by itself, as a long list. */
  fills?: boolean;
  children: ReactNode;
  /** The sheet's main action, which stays in view while the content scrolls. */
  footer?: ReactNode;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const still = useReducedMotion();
  const [shown, setShown] = useState(false);
  useSheetTurn(open, shown, () => setShown(true));
  useOpenSheet(shown, onClose);
  const away = useSharedValue(1);
  const pulled = useSharedValue(0);

  useEffect(() => {
    if (!shown) return;
    if (open) pulled.value = 0;
    away.value = withTiming(
      open ? 0 : 1,
      { duration: still ? 150 : open ? 300 : 240, easing: SHEET },
      (finished) => {
        if (finished && !open) scheduleOnRN(setShown, false);
      },
    );
  }, [open, shown, still, away, pulled]);

  // iOS says so itself, through the modal's `onDismiss`, which Android does not have.
  const left = useEffectEvent(() => onGone?.());
  const wasShown = useRef(false);
  useEffect(() => {
    if (wasShown.current && !shown && Platform.OS !== "ios") left();
    wasShown.current = shown;
  }, [shown]);

  const scrim = useAnimatedStyle(() => ({ opacity: 1 - away.value }));
  const sheet = useAnimatedStyle(() => ({
    opacity: still ? 1 - away.value : 1,
    transform: [{ translateY: (still ? 0 : away.value * height) + pulled.value }],
  }));
  const pull = Gesture.Pan()
    .onUpdate((event) => {
      pulled.value = Math.max(0, event.translationY);
    })
    .onEnd((event) => {
      if (event.translationY > FAR || event.velocityY > FAST) scheduleOnRN(onClose);
      else pulled.value = withTiming(0, { duration: 280, easing: SHEET });
    });

  return (
    <Modal
      visible={shown}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={onClose}
      onDismiss={onGone}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <Animated.View style={scrim} className="absolute inset-0 bg-scrim">
            <Pressable accessible={false} onPress={onClose} className="flex-1" />
          </Animated.View>
          <View
            pointerEvents="box-none"
            // Over the keyboard a long sheet takes what is left, and still ends under the clock.
            style={{ paddingTop: insets.top }}
            className="flex-1 items-center justify-end"
          >
            <Animated.View
              accessibilityViewIsModal
              onAccessibilityEscape={onClose}
              style={[{ [fills ? "height" : "maxHeight"]: height - insets.top - 24 }, sheet]}
              className="w-full max-w-lg shrink rounded-t-3xl bg-elevated"
            >
              <GestureDetector gesture={pull}>
                <View className="flex-row items-center gap-3 ps-5 pe-3 pt-3 pb-2">
                  <Text size="headline" accessibilityRole="header" className="flex-1">
                    {title}
                  </Text>
                  {action}
                  <IconButton
                    testID="sheet-close"
                    icon={X}
                    label={t("common.close")}
                    variant="soft"
                    onPress={onClose}
                  />
                </View>
              </GestureDetector>
              {fills ? (
                <View className="flex-1">{children}</View>
              ) : (
                <ScrollView
                  style={{ flexGrow: 0 }}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={{ paddingBottom: footer ? 12 : insets.bottom + 12 }}
                >
                  {children}
                </ScrollView>
              )}
              {footer ? (
                <View style={{ paddingBottom: insets.bottom + 12 }} className="px-5 pt-2">
                  {footer}
                </View>
              ) : null}
            </Animated.View>
          </View>
        </KeyboardAvoidingView>
        <SheetToast />
      </GestureHandlerRootView>
    </Modal>
  );
}
