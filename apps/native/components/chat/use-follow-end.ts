import type { FlashListRef } from "@shopify/flash-list";
import { type RefObject, useCallback, useMemo, useRef, useState } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

/** How close to the end, in points, a reader scrolling down has to come to be followed again. */
const NEAR_END = 80;

/**
 * Keeps a conversation at its newest line while the reader is there, and offers the way back
 * (`atEnd` false) once they scroll up. Only the reader's own finger moving up stops the following:
 * content that grows (a reply, a picture that loads, a card that opens) and the keyboard keep it.
 */
export function useFollowEnd<T>(list: RefObject<FlashListRef<T> | null>) {
  const still = useReducedMotion();
  const following = useRef(true);
  /** Whether the scroll under way is the reader's, its throw included. */
  const theirs = useRef(false);
  const settling = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastTop = useRef(0);
  const [atEnd, setAtEnd] = useState(true);

  const toEnd = useCallback(
    (smooth = false) => {
      following.current = true;
      setAtEnd(true);
      list.current?.scrollToEnd({ animated: smooth && !still });
    },
    [list, still],
  );
  /** The content or the view changed size. */
  const keep = useCallback(() => {
    if (following.current && !theirs.current) list.current?.scrollToEnd({ animated: false });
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
    const up = theirs.current && top < lastTop.current - 1 && fromEnd > 1;
    lastTop.current = top;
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
