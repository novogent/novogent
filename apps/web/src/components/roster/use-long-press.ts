import { useRef, type MouseEvent, type PointerEvent } from "react";

const HOLD_MS = 450;
const SLOP_PX = 8;

/**
 * Opens a row's menu when a finger holds it, and keeps the tap that ends the hold from following
 * the link. Mouse and pen use the right click instead.
 */
export function useLongPress(onHold: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const held = useRef(false);

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  };

  return {
    onPointerDown: (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      held.current = false;
      start.current = { x: event.clientX, y: event.clientY };
      timer.current = setTimeout(() => {
        held.current = true;
        timer.current = null;
        navigator.vibrate?.(8);
        onHold();
      }, HOLD_MS);
    },
    onPointerMove: (event: PointerEvent) => {
      const from = start.current;
      if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > SLOP_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onClick: (event: MouseEvent) => {
      if (!held.current) return;
      held.current = false;
      event.preventDefault();
    },
  };
}
