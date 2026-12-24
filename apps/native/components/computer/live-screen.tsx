import {
  BUTTON,
  clickAt,
  LONG_PRESS_MS,
  MOVE_SLOP,
  SCREEN_PAGE,
  screenPagePainter,
  SCROLL_STEP,
  type LiveState,
  type ScreenStream,
} from "@novogent/core";
import {
  type ReactNode,
  type Ref,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { type LayoutChangeEvent, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { WebView } from "react-native-webview";

import { useSession } from "@/lib/session";

import { openScreenStream } from "./screen-stream";

/** How close the screen comes: as far as a pinch goes, and where a double tap stops. */
const CLOSEST = 6;
const CLOSER = 2.5;
/** Two fingers that spread or close by this share zoom; until then they scroll. */
const PINCHED = 0.08;
/** A page that keeps failing to draw is given up. */
const PAGES = 4;

interface Spot {
  x: number;
  y: number;
}
interface Close extends Spot {
  scale: number;
}

const WHOLE: Close = { scale: 1, x: 0, y: 0 };

export interface LiveScreenHandle {
  /** The session, for keys and pasting; null while not connected. */
  session: () => ScreenStream["session"];
  /** The whole screen again. */
  whole: () => void;
}

/**
 * A Bot's screen as it is now, drawn by a page of the app's own that never holds the session. In
 * control, a tap clicks, a finger held down clicks right, a dragging finger holds the left button
 * and two fingers scroll; watching, one finger moves what is zoomed. A pinch zooms either way.
 */
export function LiveScreen({
  ref,
  botId,
  size,
  yours,
  label,
  hint,
  onState,
  onSize,
  onZoomed,
  children,
}: {
  ref: Ref<LiveScreenHandle>;
  botId: string;
  size: { width: number; height: number };
  yours: boolean;
  label: string;
  hint: string;
  onState: (state: LiveState) => void;
  onSize: (size: { width: number; height: number }) => void;
  onZoomed: (zoomed: boolean) => void;
  /** Stands over the screen until it is live. */
  children?: ReactNode;
}) {
  const { socket } = useSession();
  const still = useReducedMotion();
  const view = useRef<WebView<object>>(null);
  const painter = useRef<ReturnType<typeof screenPagePainter> | null>(null);
  const stream = useRef<ScreenStream | null>(null);
  const [page, setPage] = useState({ number: 1, ready: false });
  const [box, setBox] = useState({ width: 0, height: 0 });
  const source = useMemo(() => ({ html: SCREEN_PAGE }), []);

  const { number, ready } = page;
  const again = () =>
    setPage((now) =>
      now.number === number && now.number < PAGES ? { number: number + 1, ready: false } : now,
    );
  useEffect(() => {
    if (!ready) return;
    const made = screenPagePainter(
      (message) => view.current?.postMessage(message),
      () => {
        if (number < PAGES)
          setPage((now) => (now.number === number ? { number: number + 1, ready: false } : now));
        else {
          stream.current?.stop();
          onState({ phase: "ended", why: "refused" });
        }
      },
    );
    painter.current = made;
    stream.current = openScreenStream({ botId, socket, painter: made, onState, onSize });
    return () => {
      stream.current?.stop();
      stream.current = null;
      made.close();
      painter.current = null;
    };
  }, [botId, socket, ready, number, onState, onSize]);

  // The screen at its largest in the room it has, then brought closer around its middle.
  const fit =
    box.width && box.height ? Math.min(box.width / size.width, box.height / size.height) : 0;
  const width = size.width * fit;
  const height = size.height * fit;
  const close = useRef<Close>(WHOLE);
  const from = useRef<Close & { at: Spot }>({ ...WHOLE, at: { x: 0, y: 0 } });
  const shown = useSharedValue<Close>(WHOLE);
  const show = ({ scale, x, y }: Close, moved = 0) => {
    const next = Math.min(CLOSEST, Math.max(1, scale));
    const edgeX = Math.max(0, (width * next - box.width) / 2);
    const edgeY = Math.max(0, (height * next - box.height) / 2);
    const placed = {
      scale: next,
      x: Math.min(edgeX, Math.max(-edgeX, x)),
      y: Math.min(edgeY, Math.max(-edgeY, y)),
    };
    close.current = placed;
    shown.value = moved && !still ? withTiming(placed, { duration: moved }) : placed;
    onZoomed(next > 1);
  };
  /** Brings what was under `from.at` closer and puts it under `to`. */
  const bring = (scale: number, to: Spot, moved = 0) => {
    const start = from.current;
    const next = Math.min(CLOSEST, Math.max(1, scale));
    const grown = next / start.scale;
    show(
      {
        scale: next,
        x: to.x - box.width / 2 - (start.at.x - box.width / 2 - start.x) * grown,
        y: to.y - box.height / 2 - (start.at.y - box.height / 2 - start.y) * grown,
      },
      moved,
    );
  };
  const begin = (at: Spot) => {
    from.current = { ...close.current, at };
  };
  useImperativeHandle(ref, () => ({
    session: () => stream.current?.session ?? null,
    whole: () => show(WHOLE, 220),
  }));

  /** The place on the Bot's screen under a finger, or null beside it. */
  const placeOf = (finger: Spot): Spot | null => {
    const { scale, x, y } = close.current;
    const across = (finger.x - box.width / 2 - x) / (width * scale) + 0.5;
    const down = (finger.y - box.height / 2 - y) / (height * scale) + 0.5;
    if (!(across >= 0 && across <= 1 && down >= 0 && down <= 1)) return null;
    return { x: across * size.width, y: down * size.height };
  };
  const click = (finger: Spot, button: number) => {
    const at = placeOf(finger);
    if (at) clickAt(stream.current?.session, at, button);
  };

  const dragged = useRef<Spot | null>(null);
  const two = useRef<{ does: "scroll" | "zoom" | null; at: Spot | null; steps: Spot }>({
    does: null,
    at: null,
    steps: { x: 0, y: 0 },
  });
  /** One press of the wheel for each step the fingers moved; a finger moved up scrolls down. */
  const wheel = (axis: "x" | "y", moved: number) => {
    const { at, steps } = two.current;
    const session = stream.current?.session;
    const wanted = Math.trunc(moved / SCROLL_STEP);
    const button =
      axis === "y"
        ? wanted < steps.y
          ? BUTTON.wheelDown
          : BUTTON.wheelUp
        : wanted < steps.x
          ? BUTTON.wheelRight
          : BUTTON.wheelLeft;
    for (let left = Math.abs(wanted - steps[axis]); left > 0 && at && session; left -= 1) {
      session.pointer(at.x, at.y, button);
      session.pointer(at.x, at.y, 0);
    }
    two.current = { ...two.current, steps: { ...steps, [axis]: wanted } };
  };

  const pinch = Gesture.Pinch()
    .runOnJS(true)
    .onStart((event) => {
      two.current = { ...two.current, does: yours ? two.current.does : "zoom" };
      begin({ x: event.focalX, y: event.focalY });
    })
    .onUpdate((event) => {
      if (event.numberOfPointers < 2) return;
      if (!two.current.does && Math.abs(event.scale - 1) > PINCHED)
        two.current = { ...two.current, does: "zoom" };
      if (two.current.does === "zoom")
        bring(from.current.scale * event.scale, { x: event.focalX, y: event.focalY });
    })
    .onFinalize(() => {
      if (two.current.does === "zoom") two.current = { ...two.current, does: null };
    });
  const scroll = Gesture.Pan()
    .runOnJS(true)
    .enabled(yours)
    .minPointers(2)
    .onStart((event) => {
      two.current = { does: null, at: placeOf(event), steps: { x: 0, y: 0 } };
    })
    .onUpdate(({ translationX, translationY }) => {
      if (two.current.does === "zoom") return;
      if (Math.max(Math.abs(translationX), Math.abs(translationY)) >= SCROLL_STEP)
        two.current = { ...two.current, does: "scroll" };
      if (two.current.does !== "scroll") return;
      // The stronger direction alone, so a page does not slide sideways under a slanted move.
      if (Math.abs(translationY) >= Math.abs(translationX)) wheel("y", translationY);
      else wheel("x", translationX);
    })
    .onFinalize(() => {
      two.current = { does: null, at: null, steps: { x: 0, y: 0 } };
    });
  const drag = Gesture.Pan()
    .runOnJS(true)
    .enabled(yours)
    .maxPointers(1)
    .minDistance(MOVE_SLOP)
    .onStart((event) => {
      const at = placeOf({
        x: event.x - event.translationX,
        y: event.y - event.translationY,
      });
      dragged.current = at;
      if (at) stream.current?.session?.pointer(at.x, at.y, BUTTON.left);
    })
    .onUpdate((event) => {
      const at = dragged.current && placeOf(event);
      if (!at) return;
      dragged.current = at;
      stream.current?.session?.pointer(at.x, at.y, BUTTON.left);
    })
    .onFinalize(() => {
      const at = dragged.current;
      dragged.current = null;
      if (at) stream.current?.session?.pointer(at.x, at.y, 0);
    });
  const hold = Gesture.LongPress()
    .runOnJS(true)
    .enabled(yours)
    .minDuration(LONG_PRESS_MS)
    .maxDistance(MOVE_SLOP)
    .onStart((event) => click(event, BUTTON.right));
  const tap = Gesture.Tap()
    .runOnJS(true)
    .enabled(yours)
    .maxDuration(LONG_PRESS_MS)
    .onEnd((event, done) => {
      if (done) click(event, BUTTON.left);
    });
  const look = Gesture.Pan()
    .runOnJS(true)
    .enabled(!yours)
    .maxPointers(1)
    .onStart(() => begin({ x: 0, y: 0 }))
    .onUpdate((event) => {
      const { scale, x, y } = from.current;
      show({ scale, x: x + event.translationX, y: y + event.translationY });
    });
  const twice = Gesture.Tap()
    .runOnJS(true)
    .enabled(!yours)
    .numberOfTaps(2)
    .onEnd((event) => {
      begin(event);
      if (close.current.scale > 1) show(WHOLE, 220);
      else bring(CLOSER, event, 220);
    });
  const gestures = Gesture.Race(Gesture.Simultaneous(pinch, scroll), drag, look, hold, tap, twice);

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: shown.value.x },
      { translateY: shown.value.y },
      { scale: shown.value.scale },
    ],
  }));
  const measure = ({ nativeEvent }: LayoutChangeEvent) => {
    const { width: wide, height: high } = nativeEvent.layout;
    setBox({ width: wide, height: high });
    // A turned phone or an opened keyboard leaves other edges than the zoom was placed for.
    close.current = WHOLE;
    shown.value = WHOLE;
    onZoomed(false);
  };

  return (
    <GestureDetector gesture={gestures}>
      <View
        testID="live-screen"
        accessible
        accessibilityRole="image"
        accessibilityLabel={label}
        accessibilityHint={hint}
        onLayout={measure}
        className="flex-1 items-center justify-center overflow-hidden"
      >
        <Animated.View
          style={[{ width, height }, style]}
          className={`overflow-hidden rounded-lg border bg-sunken ${
            yours ? "border-accent" : "border-line-strong"
          }`}
        >
          <WebView<object>
            key={number}
            ref={view}
            source={source}
            originWhitelist={["about:*"]}
            pointerEvents="none"
            scrollEnabled={false}
            overScrollMode="never"
            incognito
            cacheEnabled={false}
            setSupportMultipleWindows={false}
            style={{ flex: 1, backgroundColor: "transparent" }}
            onMessage={({ nativeEvent }) => {
              if (nativeEvent.data === '{"ready":true}')
                setPage((now) => (now.number === number ? { number, ready: true } : now));
              else painter.current?.heard(nativeEvent.data);
            }}
            onContentProcessDidTerminate={again}
            onRenderProcessGone={again}
          />
          {children}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
