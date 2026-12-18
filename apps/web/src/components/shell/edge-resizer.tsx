import { cn } from "@novogent/ui/lib/utils";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

const STEP = 16;
/** Arrow keys repeat; the width is kept once they rest. */
const KEEP_AFTER_KEYS_MS = 400;

/** A column's narrowest, widest and usual width, in CSS pixels. */
export interface EdgeBounds {
  min: number;
  max: number;
  usual: number;
}

/**
 * How wide `column` can show at most: `max`, or less where its own max-width holds it. Measured with
 * its transition off, and laid out at its old width again before the transition returns, so the
 * measuring animates nothing.
 */
function widest(column: HTMLElement, max: number): number {
  const { width, transition } = column.style;
  column.style.transition = "none";
  column.style.width = `${max}px`;
  const room = column.getBoundingClientRect().width;
  column.style.width = width;
  void column.offsetWidth;
  column.style.transition = transition;
  return Math.floor(room);
}

/**
 * A column's edge, which a pointer drags to set its width (double-click: the usual width) and arrow
 * keys step. While it moves only the column's `variable` changes, so nothing else renders on every
 * frame; the width is kept once it rests, never wider than the column could show. Dragged under half
 * its narrowest width the column folds (`onFold`), and dragged out past that again it opens.
 */
export function EdgeResizer({
  column,
  edge,
  variable,
  bounds,
  width,
  folded,
  label,
  hint,
  onResize,
  onFold,
  onDragEnd,
  className,
}: {
  /** The id of the column it sizes. */
  column: string;
  /** The column's side it sits on: "end" for a column at the window's start, "start" for one at its end. */
  edge: "start" | "end";
  /** The custom property the column's width comes from. */
  variable: `--${string}`;
  bounds: EdgeBounds;
  width: number;
  folded: boolean;
  label: string;
  hint: string;
  /** The width to keep, or null for the usual one. */
  onResize: (width: number | null) => void;
  onFold: (folded: boolean) => void;
  /** The pointer let go, with the column folded or open. */
  onDragEnd?: (folded: boolean) => void;
  /** How far it reaches from top to bottom. */
  className?: string;
}) {
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{
    anchor: number;
    fromLeft: boolean;
    room: number | null;
    width: number;
    folded: boolean;
  } | null>(null);
  const keyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keyed = useRef(width);
  const resize = useRef(onResize);
  useLayoutEffect(() => {
    resize.current = onResize;
  });
  // A column that closes before the keys rest still keeps the width they set.
  useEffect(
    () => () => {
      if (keyTimer.current === null) return;
      clearTimeout(keyTimer.current);
      resize.current(keyed.current);
    },
    [],
  );

  const target = () => document.getElementById(column);
  const show = (next: number) => target()?.style.setProperty(variable, `${next}px`);
  // At least the narrowest width, which the account takes, even where less room shows less of it.
  const fit = (raw: number, room: number) =>
    Math.round(Math.max(bounds.min, Math.min(bounds.max, room, raw)));
  // The column grows away from its other side, which stays where it is.
  const growsRight = (element: HTMLElement) =>
    (edge === "end") !== (getComputedStyle(element).direction === "rtl");

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const element = target();
    if (!element) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const box = element.getBoundingClientRect();
    const fromLeft = growsRight(event.currentTarget);
    drag.current = {
      anchor: fromLeft ? box.left : box.right,
      fromLeft,
      // A folded column has no width of its own to measure; it is measured once it opens.
      room: folded ? null : widest(element, bounds.max),
      width,
      folded,
    };
    // The pointer leaves the thin edge while it drags; the whole page keeps its cursor meanwhile.
    document.body.style.cursor = "col-resize";
    setDragging(true);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const now = drag.current;
    if (!now) return;
    const raw = now.fromLeft ? event.clientX - now.anchor : now.anchor - event.clientX;
    const fold = raw < bounds.min / 2;
    if (fold !== now.folded) {
      now.folded = fold;
      onFold(fold);
    }
    if (fold) return;
    const element = target();
    if (now.room === null && !folded && element) now.room = widest(element, bounds.max);
    now.width = fit(raw, now.room ?? bounds.max);
    show(now.width);
  };

  const onPointerEnd = () => {
    const now = drag.current;
    drag.current = null;
    document.body.style.removeProperty("cursor");
    setDragging(false);
    if (!now) return;
    if (!now.folded && now.width !== width) onResize(now.width);
    onDragEnd?.(now.folded);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const element = target();
    if (!element || folded) return;
    const wider = growsRight(event.currentTarget) ? "ArrowRight" : "ArrowLeft";
    const step = STEP * (event.shiftKey ? 4 : 1);
    const arrow = event.key === "ArrowLeft" || event.key === "ArrowRight";
    if (!arrow && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const room = widest(element, bounds.max);
    const from = Math.min(keyTimer.current ? keyed.current : width, room);
    const next = fit(
      arrow
        ? from + (event.key === wider ? step : -step)
        : event.key === "Home"
          ? bounds.min
          : bounds.max,
      room,
    );
    keyed.current = next;
    show(next);
    clearTimeout(keyTimer.current ?? undefined);
    keyTimer.current = setTimeout(() => {
      keyTimer.current = null;
      onResize(next);
    }, KEEP_AFTER_KEYS_MS);
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-controls={column}
      aria-label={label}
      aria-valuemin={bounds.min}
      aria-valuemax={bounds.max}
      aria-valuenow={folded ? undefined : width}
      aria-hidden={folded ? true : undefined}
      tabIndex={folded ? -1 : 0}
      title={hint}
      data-resizer={column}
      data-dragging={dragging ? "" : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onDoubleClick={() => {
        if (folded) return;
        show(bounds.usual);
        onResize(null);
      }}
      onKeyDown={onKeyDown}
      className={cn(
        "group/resizer absolute z-10 w-2 cursor-col-resize touch-none select-none",
        edge === "end" ? "-end-1" : "-start-1",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-2 start-[3px] w-0.5 rounded-full transition-colors duration-150",
          "group-hover/resizer:bg-line-strong group-focus-visible/resizer:bg-accent",
          dragging && "bg-accent group-hover/resizer:bg-accent",
        )}
      />
    </div>
  );
}
