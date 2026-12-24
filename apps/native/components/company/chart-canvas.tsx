import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { Maximize, Minus, Plus, X } from "lucide-react-native";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { I18nManager, ScrollView, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, Pattern, Rect } from "react-native-svg";
import { scheduleOnRN, scheduleOnUI } from "react-native-worklets";
import { useCSSVariable } from "uniwind";

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 1.5;
/** The least a chart opens at, so its words stay readable; a wider chart opens scrolled instead. */
const OPEN_ZOOM = 0.75;
const STEP = 1.2;
const PAD = 40;
/** The room the floating panel takes at the end, with the gap beside it. */
const PANEL_ROOM = 312;
/** The least height of the view, and what of the screen stays for the page around it. */
const LEAST_HEIGHT = 320;
const PAGE_ROOM = 260;
/** Half the widest card and a margin: how much of a pressed card must clear the panel. */
const CARD_ROOM = 150;
/** Wide enough that the chart is never squeezed before it is measured. */
const UNBOUND = 100_000;

interface Size {
  w: number;
  h: number;
}

const within = (value: number, low: number, high: number) => {
  "worklet";
  return Math.min(high, Math.max(low, value));
};

/** Where the chart's edge may stand along one side: centred while it fits, else moved end to end. */
const settle = (at: number, room: number, length: number) => {
  "worklet";
  const free = room - 2 * PAD - length;
  return free >= 0 ? PAD + free / 2 : within(at, room - PAD - length, PAD);
};

export interface CanvasPanel {
  /** The panel's accessible name. */
  label: string;
  content: ReactNode;
  onClose: () => void;
}

/**
 * A chart larger than the page, on a dotted ground: a finger moves it, two fingers and the buttons
 * zoom it, and one button fits it whole. It opens at full size, or smaller down to `OPEN_ZOOM` to
 * fit its width. `panel` floats over its end, and the pressed card moves clear of it.
 */
export function ChartCanvas({
  label,
  panel,
  children,
}: {
  label: string;
  panel: CanvasPanel | null;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const window = useWindowDimensions();
  const still = useReducedMotion();
  const dots = String(useCSSVariable("--color-line-strong"));
  const [stage, setStage] = useState<Size | null>(null);
  const [chart, setChart] = useState<Size | null>(null);
  const [opened, setOpened] = useState<number | null>(null);
  const [level, setLevel] = useState(1);
  const box = useRef<View>(null);
  const pressed = useRef<number | null>(null);
  const scale = useSharedValue(1);
  const x = useSharedValue(PAD);
  const y = useSharedValue(PAD);
  const from = useSharedValue({ scale: 1, x: PAD, y: PAD });

  const open = panel !== null;
  const width = (stage?.w ?? 0) - (open ? PANEL_ROOM : 0);
  const full = chart ?? { w: 0, h: 0 };
  const height = within(
    full.h * (opened ?? 1) + 2 * PAD,
    LEAST_HEIGHT,
    Math.max(LEAST_HEIGHT, window.height - PAGE_ROOM),
  );
  const duration = still ? 0 : 220;

  /** Zooms to `target` with the point at (`atX`, `atY`) of the view kept where it is. */
  const place = (target: number, atX: number, atY: number, time: number) => {
    "worklet";
    const next = within(target, MIN_ZOOM, MAX_ZOOM);
    const grown = next / from.value.scale;
    const nextX = settle(atX - (atX - from.value.x) * grown, width, full.w * next);
    const top = atY - (atY - from.value.y) * grown;
    const nextY = full.h * next + 2 * PAD <= height ? PAD : settle(top, height, full.h * next);
    scale.value = time > 0 ? withTiming(next, { duration: time }) : next;
    x.value = time > 0 ? withTiming(nextX, { duration: time }) : nextX;
    y.value = time > 0 ? withTiming(nextY, { duration: time }) : nextY;
    scheduleOnRN(setLevel, next);
  };
  const begin = () => {
    "worklet";
    from.value = { scale: scale.value, x: x.value, y: y.value };
  };
  // Both steps run together on the UI thread: a value written from here is not readable here at once.
  const zoomBy = (by: number) =>
    scheduleOnUI(() => {
      "worklet";
      begin();
      place(scale.value * by, width / 2, height / 2, duration);
    });
  const fit = () => {
    const whole = Math.min(1, (width - 2 * PAD) / full.w, (height - 2 * PAD) / full.h);
    scheduleOnUI(() => {
      "worklet";
      begin();
      place(whole, width / 2, 0, duration);
    });
  };

  const start = useEffectEvent((size: Size, room: number) => {
    const first = within((room - 2 * PAD) / size.w, OPEN_ZOOM, 1);
    setOpened(first);
    setLevel(first);
    scale.value = first;
    x.value = (room - size.w * first) / 2;
    y.value = PAD;
  });
  const measured = stage !== null && chart !== null;
  useEffect(() => {
    if (stage && chart) start(chart, stage.w);
    // Only the first measure places the chart; from then on the person moves it.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [measured]);

  const clear = useEffectEvent(() => {
    const at = pressed.current;
    if (at === null || !stage) return;
    const free = stage.w - PANEL_ROOM;
    box.current?.measureInWindow((left) => {
      const over = at - left + CARD_ROOM - free;
      if (over > 0) x.value = withTiming(x.value - over, { duration });
    });
  });
  useEffect(() => {
    if (open) clear();
  }, [open]);

  const pinch = Gesture.Pinch()
    .onStart(begin)
    .onUpdate((event) => place(from.value.scale * event.scale, event.focalX, event.focalY, 0));
  const drag = Gesture.Pan()
    .maxPointers(1)
    // Less than the page's own scroll needs, so a finger on the chart moves the chart.
    .minDistance(6)
    .onStart(begin)
    .onUpdate((event) => {
      x.value = settle(from.value.x + event.translationX, width, full.w * scale.value);
      y.value =
        full.h * scale.value + 2 * PAD <= height
          ? PAD
          : settle(from.value.y + event.translationY, height, full.h * scale.value);
    });
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }],
  }));

  return (
    <View
      ref={box}
      onLayout={({ nativeEvent: { layout } }) => setStage({ w: layout.width, h: layout.height })}
      className="overflow-hidden rounded-3xl border border-line"
      // Moving and zooming count from the left in every language; the members keep their own way.
      style={{ height, direction: "ltr" }}
    >
      <View pointerEvents="none" className="absolute inset-0">
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="dots" width={20} height={20} patternUnits="userSpaceOnUse">
              <Circle cx={10} cy={10} r={1} fill={dots} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#dots)" />
        </Svg>
      </View>
      <GestureDetector gesture={Gesture.Simultaneous(pinch, drag)}>
        <View
          accessibilityLabel={label}
          className="flex-1"
          onTouchStart={({ nativeEvent }) => {
            pressed.current = nativeEvent.pageX;
          }}
        >
          <View className="absolute start-0 top-0 items-start" style={{ width: UNBOUND }}>
            <Animated.View
              onLayout={({ nativeEvent: { layout } }) =>
                setChart({ w: layout.width, h: layout.height })
              }
              style={[
                { transformOrigin: [0, 0, 0], direction: I18nManager.isRTL ? "rtl" : "ltr" },
                { opacity: opened === null ? 0 : 1 },
                style,
              ]}
            >
              {children}
            </Animated.View>
          </View>
        </View>
      </GestureDetector>
      <View
        accessibilityLabel={t("company.organization.canvas.controls")}
        className="absolute start-3 bottom-3 flex-row items-center rounded-full bg-elevated p-1 shadow-float"
      >
        <IconButton
          testID="chart-zoom-out"
          icon={Minus}
          label={t("company.organization.canvas.zoomOut")}
          disabled={level <= MIN_ZOOM}
          onPress={() => zoomBy(1 / STEP)}
        />
        <Text
          size="footnote"
          tone="ink-2"
          accessibilityLiveRegion="polite"
          className="min-w-11 text-center tabular-nums"
        >
          {t("company.organization.canvas.zoomLevel", { percent: Math.round(level * 100) })}
        </Text>
        <IconButton
          testID="chart-zoom-in"
          icon={Plus}
          label={t("company.organization.canvas.zoomIn")}
          disabled={level >= MAX_ZOOM}
          onPress={() => zoomBy(STEP)}
        />
        <View className="mx-1 h-5 w-px bg-line" />
        <IconButton
          testID="chart-fit"
          icon={Maximize}
          label={t("company.organization.canvas.fit")}
          onPress={fit}
        />
      </View>
      {panel ? (
        <View pointerEvents="box-none" className="absolute inset-y-3 end-3 w-75">
          <View
            accessibilityLabel={panel.label}
            className="max-h-full overflow-hidden rounded-3xl bg-elevated shadow-float"
          >
            <ScrollView contentContainerClassName="p-5">{panel.content}</ScrollView>
            <View className="absolute end-2 top-2">
              <IconButton
                testID="close-member"
                icon={X}
                variant="soft"
                label={t("common.close")}
                onPress={panel.onClose}
              />
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}
