import type { BoardCard, BoardColumn } from "@novogent/api/schemas/board";
import { cardMoves } from "@novogent/core";
import { columnTakes } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Text } from "@novogent/ui-native/components/text";
import { ImpactFeedbackStyle, impactAsync, selectionAsync } from "expo-haptics";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { StatusMark } from "./parts";

// The board's cards held and dragged onto its columns. A card's menu is the screen reader's and a
// single tap's way to move it; the move's notice says what happened and undoes it.

interface Place {
  column: BoardColumn;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Dragging {
  held: BoardCard | null;
  over: BoardColumn | null;
  put: (place: Place) => void;
  gestureFor: (card: BoardCard) => ReturnType<typeof Gesture.Pan>;
}

const Drag = createContext<Dragging | null>(null);

function useDrag(): Dragging {
  const drag = useContext(Drag);
  if (!drag) throw new Error("a card is dragged outside BoardDrag");
  return drag;
}

const HOLD_MS = 300;
/** The held card's width, and how far over the finger it floats so its title stays in sight. */
const GHOST = { width: 260, lift: 72 };

/**
 * Lets the board's cards be held and dragged onto its columns; `onMove` gets each drop Hermes may
 * take. With `tray` the columns a card can go to come up at the top of the screen while it is held,
 * for a board that shows one column at a time.
 */
export function BoardDrag({
  children,
  tray,
  onMove,
}: {
  children: ReactNode;
  tray: boolean;
  onMove: (id: string, to: BoardColumn) => void;
}) {
  const { t } = useTranslation();
  const root = useRef<View>(null);
  const [held, setHeld] = useState<BoardCard | null>(null);
  const [over, setOver] = useState<BoardColumn | null>(null);
  const known = useRef<Place[]>([]);
  const places = useSharedValue<Place[]>([]);
  const under = useSharedValue<BoardColumn | null>(null);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const origin = useSharedValue({ x: 0, y: 0 });

  const put = useCallback(
    (place: Place) => {
      known.current = [...known.current.filter(({ column }) => column !== place.column), place];
      places.value = known.current;
    },
    [places],
  );

  const drag = useMemo<Dragging>(() => {
    const begin = (card: BoardCard) => {
      known.current = [];
      places.value = [];
      root.current?.measureInWindow((left, top) => {
        origin.value = { x: left, y: top };
      });
      void impactAsync(ImpactFeedbackStyle.Medium);
      setHeld(card);
    };
    const hover = (column: BoardColumn | null) => {
      setOver(column);
      if (column) void selectionAsync();
    };
    const end = () => {
      setHeld(null);
      setOver(null);
    };
    return {
      held,
      over,
      put,
      gestureFor: (card) =>
        Gesture.Pan()
          .enabled(!card.transferTo && cardMoves(card.status).length > 0)
          .activateAfterLongPress(HOLD_MS)
          .onStart((event) => {
            x.value = event.absoluteX;
            y.value = event.absoluteY;
            under.value = null;
            scheduleOnRN(begin, card);
          })
          .onUpdate((event) => {
            x.value = event.absoluteX;
            y.value = event.absoluteY;
            const hit = places.value.find(
              (place) =>
                event.absoluteX >= place.x &&
                event.absoluteX <= place.x + place.width &&
                event.absoluteY >= place.y &&
                event.absoluteY <= place.y + place.height,
            );
            const column = hit ? hit.column : null;
            if (column === under.value) return;
            under.value = column;
            scheduleOnRN(hover, column);
          })
          .onEnd((_event, done) => {
            if (done && under.value) scheduleOnRN(onMove, card.id, under.value);
          })
          .onFinalize(() => {
            scheduleOnRN(end);
          }),
    };
  }, [held, over, put, onMove, places, under, x, y, origin]);

  const ghost = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value - origin.value.x - GHOST.width / 2 },
      { translateY: y.value - origin.value.y - GHOST.lift },
      { rotate: "2deg" },
    ],
  }));

  return (
    <Drag.Provider value={drag}>
      <View ref={root} collapsable={false} className="flex-1">
        {children}
        {tray && held ? <Tray card={held} /> : null}
        {held ? (
          <Animated.View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[{ width: GHOST.width }, ghost]}
            className="absolute start-0 top-0 rounded-2xl bg-elevated px-4 py-3 shadow-float"
          >
            <Text strong numberOfLines={2}>
              {held.title}
            </Text>
            <Text size="caption" tone="ink-2">
              {over ? t(`board.columns.${over}`) : t(`board.columns.${held.status}`)}
            </Text>
          </Animated.View>
        ) : null}
      </View>
    </Drag.Provider>
  );
}

/** The columns a held card can go to, at the top of the screen however far the page is scrolled. */
function Tray({ card }: { card: BoardCard }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <Animated.View
      entering={FadeIn.duration(150)}
      exiting={FadeOut.duration(150)}
      pointerEvents="none"
      style={{ top: insets.top + 8 }}
      className="absolute inset-x-3 gap-2 rounded-3xl bg-elevated p-3 shadow-float"
    >
      <Text size="footnote" tone="ink-2" className="px-1">
        {t("board.dropHere")}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {cardMoves(card.status).map((to) =>
          to === "archived" ? null : <TrayColumn key={to} column={to} />,
        )}
      </View>
    </Animated.View>
  );
}

function TrayColumn({ column }: { column: BoardColumn }) {
  const { t } = useTranslation();
  const drop = useColumnDrop(column);
  if (!drop.takes) return null;
  return (
    <View
      ref={drop.ref}
      onLayout={drop.onLayout}
      collapsable={false}
      className={`min-h-14 grow basis-[45%] flex-row items-center justify-center gap-2 rounded-2xl px-3 ${
        drop.over ? "bg-accent" : "bg-fill-1"
      }`}
    >
      <StatusMark status={column} />
      <Text size="subhead" strong tone={drop.over ? "accent-ink" : "ink"}>
        {t(`board.columns.${column}`)}
      </Text>
    </View>
  );
}

/** A card's place in its list: held, it drags onto another column while its place stays faded. */
export function CardItem({ card, children }: { card: BoardCard; children: ReactNode }) {
  const { held, gestureFor } = useDrag();
  return (
    <GestureDetector gesture={gestureFor(card)}>
      <View collapsable={false} className={held?.id === card.id ? "opacity-40" : ""}>
        {children}
      </View>
    </GestureDetector>
  );
}

/**
 * A column a card can be dropped on. While a card is held, `takes` says whether Hermes would take it
 * here and `over` whether it would land here now. The caller puts `ref` and `onLayout` on its view.
 */
export function useColumnDrop(column: BoardColumn) {
  const { held, over, put } = useDrag();
  const ref = useRef<View>(null);
  const takes = held !== null && columnTakes(held.status, column);
  const measure = () => {
    if (!takes) return;
    ref.current?.measureInWindow((x, y, width, height) => put({ column, x, y, width, height }));
  };
  useEffect(() => {
    if (!takes) return;
    ref.current?.measureInWindow((x, y, width, height) => put({ column, x, y, width, height }));
  }, [takes, column, put]);
  return { ref, onLayout: measure, takes, over: takes && over === column };
}
