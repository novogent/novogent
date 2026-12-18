import { useRef, type MouseEvent, type PointerEvent } from "react";

/**
 * Handlers for an element that closes on a press on its own ground (a dialog's backdrop). A click's
 * target is the common ancestor of where the press began and ended, so a press that begins on a
 * control and ends on a popup's layer inside the dialog also lands on the dialog; only a press
 * that began on the ground itself closes.
 */
export function useBackdropPress<T extends HTMLElement>(onPress: () => void) {
  const began = useRef(false);
  return {
    onPointerDown: (event: PointerEvent<T>) => {
      began.current = event.target === event.currentTarget;
    },
    onClick: (event: MouseEvent<T>) => {
      const own = began.current && event.target === event.currentTarget;
      began.current = false;
      if (own) onPress();
    },
  };
}
