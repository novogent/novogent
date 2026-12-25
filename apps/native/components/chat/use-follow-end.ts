import type { FlashListRef } from "@shopify/flash-list";
import { type RefObject, useCallback, useMemo, useRef, useState } from "react";
import { type NativeScrollEvent, type NativeSyntheticEvent, Platform } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

/** How close to the end, in points, a reader scrolling down has to come to be followed again. */
const NEAR_END = 80;

/** How long, in milliseconds, a scroll this hook asked for may still move the list. */
const OWN_SCROLL = 400;

/**
 * Keeps a conversation at its newest line while the reader is there, and offers the way back
 * (`atEnd` false) once they scroll up. Only the reader moving up stops the following, with a finger
 * or by a press on an iPhone's status bar: content that grows (a reply, a picture that loads, a card
 * that opens) and the keyboard keep it.
 */
export function useFollowEnd<T>(list: RefObject<FlashListRef<T> | null>) {
  const still = useReducedMotion();
  const following = useRef(true);
  /** Whether the scroll under way is the reader's, its throw included. */
  const theirs = useRef(false);
  const settling = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastTop = useRef(0);
  const lastSize = useRef(0);
  const asked = useRef(0);
  const [atEnd, setAtEnd] = useState(true);

  const toEnd = useCallback(
    (smooth = false) => {
      following.current = true;
      setAtEnd(true);
      asked.current = performance.now();
      list.current?.scrollToEnd({ animated: smooth && !still });
    },
    [list, still],
  );
  /** The content or the view changed size. */
  const keep = useCallback(() => {
    if (!following.current || theirs.current) return;
    asked.current = performance.now();
    list.current?.scrollToEnd({ animated: false });
  }, [list]);
  const stick = useCallback(() => {
    following.current = true;
  }, []);
  /** The reader goes to a message of their choice, so the end is not followed. */
  const leave = useCallback(() => {
    following.current = false;
    setAtEnd(false);
  }, []);

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const top = contentOffset.y;
    const fromEnd = contentSize.height - top - layoutMeasurement.height;
    const size = contentSize.height + layoutMeasurement.height;
    // iOS tells of a press on the status bar only once the list is at its top. Until then it shows as
    // a move up that no finger, no change of size and no scroll of this hook explains.
    const byStatusBar =
      Platform.OS === "ios" &&
      size === lastSize.current &&
      performance.now() - asked.current > OWN_SCROLL;
    const up = (theirs.current || byStatusBar) && top < lastTop.current - 1 && fromEnd > 1;
    lastTop.current = top;
    lastSize.current = size;
    const next = !up && (following.current || fromEnd < NEAR_END);
    following.current = next;
    setAtEnd(next);
  }, []);

  const scroll = useMemo(
    () => ({
      onScroll,
      scrollEventThrottle: 16,
      onScrollBeginDrag: () => {
        clearTimeout(settling.current);
        theirs.current = true;
      },
      // A finger lifted without a throw ends its scroll here; a throw ends with its momentum.
      onScrollEndDrag: () => {
        settling.current = setTimeout(() => {
          theirs.current = false;
        }, 120);
      },
      onMomentumScrollBegin: () => clearTimeout(settling.current),
      onMomentumScrollEnd: () => {
        theirs.current = false;
      },
      onContentSizeChange: keep,
    }),
    [onScroll, keep],
  );
  return useMemo(
    () => ({ atEnd, toEnd, stick, leave, keep, scroll }),
    [atEnd, toEnd, stick, leave, keep, scroll],
  );
}
