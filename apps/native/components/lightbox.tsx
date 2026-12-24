import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { SheetToast } from "@novogent/ui-native/components/toast";
import { useOpenSheet } from "@novogent/ui-native/open-sheets";
import { Share, X } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { ActivityIndicator, Modal, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** How close a picture comes: as far as a pinch goes, and where a double tap stops. */
const CLOSEST = 8;
const CLOSER = 2.5;

/** The share sheet beside the lightbox's close button, for its `actions`. */
export function LightboxDownload({
  name,
  busy,
  onDownload,
}: {
  name: string;
  busy: boolean;
  onDownload: () => void;
}) {
  const { t } = useTranslation();
  if (busy)
    return (
      <View
        accessible
        accessibilityLabel={t("common.loading")}
        className="size-control-md items-center justify-center"
      >
        <ActivityIndicator />
      </View>
    );
  return (
    <IconButton
      testID="lightbox-share"
      icon={Share}
      label={t("phone.files.shareNamed", { name })}
      onPress={onDownload}
    />
  );
}

interface LightboxProps {
  open: boolean;
  onClose: () => void;
  /** What is shown, usually the file's name. */
  title: string;
  /** Controls before the close button. */
  actions?: ReactNode;
  /** A picture, which fingers bring closer; false for a page that scrolls by itself. */
  zooms?: boolean;
  children: ReactNode;
}

/**
 * A picture or a page over the whole screen. Two fingers or a double tap bring a picture closer,
 * and one finger then moves it. The close button, Android's Back and the screen reader's own
 * gesture close it.
 */
export function Lightbox({ open, onClose, title, actions, zooms = true, children }: LightboxProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  useOpenSheet(open, onClose);
  return (
    <Modal
      visible={open}
      statusBarTranslucent
      navigationBarTranslucent
      animationType={still ? "none" : "fade"}
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <View
          testID="lightbox"
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
          style={{ paddingTop: insets.top }}
          className="flex-1 bg-bg"
        >
          <View className="min-h-14 flex-row items-center gap-1 ps-4 pe-2">
            <Text
              size="subhead"
              strong
              accessibilityRole="header"
              numberOfLines={1}
              ellipsizeMode="middle"
              className="flex-1"
            >
              {title}
            </Text>
            {actions}
            <IconButton
              testID="lightbox-close"
              icon={X}
              label={t("common.close")}
              onPress={onClose}
            />
          </View>
          {zooms ? (
            <View style={{ paddingBottom: insets.bottom }} className="flex-1">
              <Zoom hint={t("phone.files.zoom")}>{children}</Zoom>
            </View>
          ) : (
            <View className="flex-1">{children}</View>
          )}
        </View>
        <SheetToast />
      </GestureHandlerRootView>
    </Modal>
  );
}

function Zoom({ hint, children }: { hint: string; children: ReactNode }) {
  const still = useReducedMotion();
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const from = useSharedValue({ scale: 1, x: 0, y: 0 });
  const { width, height } = stage;

  // Brings the point under the fingers closer and keeps it there, with the picture on the screen.
  const place = (to: number, atX: number, atY: number, moved: number) => {
    "worklet";
    const next = Math.min(CLOSEST, Math.max(1, to));
    const grown = next / from.value.scale;
    const pointX = atX - width / 2;
    const pointY = atY - height / 2;
    const edgeX = (width * (next - 1)) / 2;
    const edgeY = (height * (next - 1)) / 2;
    const nextX = Math.min(edgeX, Math.max(-edgeX, pointX - (pointX - from.value.x) * grown));
    const nextY = Math.min(edgeY, Math.max(-edgeY, pointY - (pointY - from.value.y) * grown));
    scale.value = moved ? withTiming(next, { duration: moved }) : next;
    x.value = moved ? withTiming(nextX, { duration: moved }) : nextX;
    y.value = moved ? withTiming(nextY, { duration: moved }) : nextY;
  };
  const begin = () => {
    "worklet";
    from.value = { scale: scale.value, x: x.value, y: y.value };
  };
  const pinch = Gesture.Pinch()
    .onStart(begin)
    .onUpdate((event) => place(from.value.scale * event.scale, event.focalX, event.focalY, 0));
  const drag = Gesture.Pan()
    .maxPointers(1)
    .onStart(begin)
    .onUpdate((event) => {
      const edgeX = (width * (scale.value - 1)) / 2;
      const edgeY = (height * (scale.value - 1)) / 2;
      x.value = Math.min(edgeX, Math.max(-edgeX, from.value.x + event.translationX));
      y.value = Math.min(edgeY, Math.max(-edgeY, from.value.y + event.translationY));
    });
  const twice = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((event) => {
      begin();
      place(scale.value > 1 ? 1 : CLOSER, event.x, event.y, still ? 0 : 220);
    });
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }],
  }));
  return (
    <GestureDetector gesture={Gesture.Simultaneous(pinch, drag, twice)}>
      <View
        accessibilityHint={hint}
        onLayout={({ nativeEvent }) => setStage(nativeEvent.layout)}
        className="flex-1 overflow-hidden"
      >
        <Animated.View style={[{ flex: 1 }, style]} className="items-center justify-center">
          {children}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
