import { CollisionPriority, CollisionType, type CollisionDetector } from "@dnd-kit/abstract";
import { defaultCollisionDetection } from "@dnd-kit/collision";
import {
  Accessibility,
  Feedback,
  PointerActivationConstraints,
  type defaultPreset,
} from "@dnd-kit/dom";
import { DOMRectangle } from "@dnd-kit/dom/utilities";
import {
  DragDropProvider,
  PointerSensor,
  useDragOperation,
  useDraggable,
  useDroppable,
} from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import { createContext, useContext, useRef, type MouseEvent, type ReactNode } from "react";

// The one module that knows the drag library; screens use only what it exports. Dragging is a
// pointer's way to move things, and each screen keeps a menu for the keyboard and a single tap
// (WCAG 2.5.7). So the keyboard sensor, which would take Enter and Space from links and buttons,
// and the library's English announcements stay off; a screen says what happened in its own words.

type Data = Record<string, unknown>;
type Plugins = (typeof defaultPreset)["plugins"];

/** How a finger starts a drag: by holding the item, or not at all, when its menu moves it. */
export type TouchDrag = "hold" | "off";

const sensorFor = (touch: TouchDrag) =>
  PointerSensor.configure({
    // A finger holds the item first so a swipe still scrolls; a mouse moves a little.
    activationConstraints(event) {
      return event.pointerType === "touch"
        ? [new PointerActivationConstraints.Delay({ value: 250, tolerance: 5 })]
        : [new PointerActivationConstraints.Distance({ value: 6 })];
    },
    preventActivation(event, source) {
      if (touch === "off" && event.pointerType === "touch") return true;
      return PointerSensor.defaults.preventActivation?.(event, source) ?? false;
    },
  });

const SENSORS: Record<TouchDrag, ReturnType<typeof sensorFor>[]> = {
  hold: [sensorFor("hold")],
  off: [sensorFor("off")],
};

/** How a dropped item lands: it slides to its place, or the list shows it there at once. */
type Landing = "slide" | "cut";

const PLUGINS: Record<Landing, (defaults: Plugins) => Plugins> = {
  slide: (defaults) => defaults.filter((plugin) => plugin !== Accessibility),
  cut: (defaults) => [
    ...defaults.filter((plugin) => plugin !== Accessibility && plugin !== Feedback),
    Feedback.configure({ dropAnimation: null }),
  ],
};

/** A finished drag: the item, what it was dropped on, and for a sorted item its old and new place. */
export interface Drop {
  id: string;
  type: string | null;
  data: Data;
  target: { id: string; data: Data } | null;
  sorted: { from: number; to: number } | null;
  /** The item was held and let go where it was. */
  still: boolean;
}

/** How far a held finger may drift and still count as holding. */
const STILL_PX = 8;

/** What is being dragged right now, as a drop place sees it. */
export interface Dragging {
  id: string;
  type: string | null;
  data: Data;
}

/** True from a drag's start until the click its release makes has gone by. */
const Dragged = createContext<{ current: boolean }>({ current: false });

const typeOf = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value) : null;

const draggingOf = (source: { id: unknown; type?: unknown; data?: Data | null }): Dragging => ({
  id: String(source.id),
  type: typeOf(source.type),
  data: source.data ?? {},
});

/**
 * Lets the items inside be dragged; `onDrop` gets every drag that was not cancelled, and `onActive`
 * says when one starts and ends. Where a drop moves the item to another list, `landing` is `cut`:
 * the slide would first carry it back to the list it left.
 */
export function DragArea({
  children,
  onDrop,
  onActive,
  touch = "hold",
  landing = "slide",
}: {
  children: ReactNode;
  onDrop: (drop: Drop) => void;
  onActive?: (active: boolean) => void;
  touch?: TouchDrag;
  landing?: Landing;
}) {
  const dragged = useRef(false);
  return (
    <Dragged.Provider value={dragged}>
      <DragDropProvider
        sensors={SENSORS[touch]}
        plugins={PLUGINS[landing]}
        onDragStart={() => {
          dragged.current = true;
          onActive?.(true);
        }}
        onDragEnd={(event) => {
          setTimeout(() => {
            dragged.current = false;
          }, 0);
          onActive?.(false);
          const { source, target, transform } = event.operation;
          if (event.canceled || !source) return;
          onDrop({
            ...draggingOf(source),
            target: target ? { id: String(target.id), data: target.data ?? {} } : null,
            sorted: isSortable(source) ? { from: source.initialIndex, to: source.index } : null,
            still: Math.hypot(transform.x, transform.y) < STILL_PX,
          });
        }}
      >
        {children}
      </DragDropProvider>
    </Dragged.Provider>
  );
}

/** Swallows the click a drag's release makes, so a dragged link or button does not also act. */
function useClickGuard() {
  const dragged = useContext(Dragged);
  return (event: MouseEvent) => {
    if (!dragged.current) return;
    event.preventDefault();
    event.stopPropagation();
  };
}

/**
 * An element that can be dragged as a whole. It is its own handle, since the library starts no drag
 * from a link or button inside a draggable that is not its handle. With `grip`, only the element
 * that takes `gripRef` starts the drag, for an item that holds a text field.
 */
export function useDragItem<E extends HTMLElement>({
  id,
  type,
  data,
  disabled = false,
  grip = false,
}: {
  id: string;
  type: string;
  data?: Data;
  disabled?: boolean;
  grip?: boolean;
}) {
  const ref = useRef<E>(null);
  const gripRef = useRef<HTMLSpanElement>(null);
  const handle = grip ? gripRef : ref;
  const { isDragging } = useDraggable({ id, type, data, element: ref, handle, disabled });
  return { ref, gripRef, isDragging, onClickCapture: useClickGuard() };
}

/** A place things can be dropped on; `accept` says which. */
export function useDropPlace({
  id,
  data,
  accept,
}: {
  id: string;
  data?: Data;
  accept: (item: Dragging) => boolean;
}) {
  const { source } = useDragOperation();
  const { ref, isDropTarget } = useDroppable({
    id,
    data,
    accept: (draggable) => accept(draggingOf(draggable)),
  });
  return { ref, over: isDropTarget, dragging: source ? draggingOf(source) : null };
}

/** An item's index and list while it belongs to a sorted list, as the list orders it right now. */
function sortedPlace(item: object | null): { index: number; group: unknown } | null {
  const sortable: unknown = item && "sortable" in item ? item.sortable : null;
  if (typeof sortable !== "object" || sortable === null) return null;
  if (!("index" in sortable) || typeof sortable.index !== "number") return null;
  return { index: sortable.index, group: "group" in sortable ? sortable.group : undefined };
}

/**
 * Where an item stands in the page right now. The library keeps each item's measure from an
 * observer that runs later, while a swap reorders the items at once; read together, the new order
 * and the old measures pick the old place again. The rectangle also reads past a running slide.
 */
function placeNow(item: object): DOMRectangle | null {
  const element: unknown = "element" in item ? item.element : null;
  return element instanceof Element ? new DOMRectangle(element) : null;
}

/**
 * Where an item of a sorted list lands: the place whose top would sit nearest the dragged item's
 * top. The library's own detection takes the item under the pointer, and an item much taller than
 * the dragged one is still under it after they swap, so they swap back and forth and the drop lands
 * in the old place. Measured against the place each move would give, one threshold separates them.
 * Anything else dragged over the list, such as a row onto a section, still lands under the pointer.
 */
const nearestPlace: CollisionDetector = (input) => {
  const { dragOperation, droppable } = input;
  const { shape } = dragOperation;
  const from = sortedPlace(dragOperation.source);
  const to = sortedPlace(droppable);
  const place = placeNow(droppable);
  if (!from || !to || from.group !== to.group || !shape || !place)
    return defaultCollisionDetection(input);
  const dragged = shape.current.boundingRectangle;
  // Taking the place of an item below moves the items between up, so it ends at that item's bottom.
  const top = to.index > from.index ? place.bottom - dragged.height : place.top;
  return {
    id: droppable.id,
    value: 1 / (1 + Math.abs(dragged.top - top)),
    type: CollisionType.Collision,
    priority: CollisionPriority.Normal,
  };
};

/**
 * An item of a list sorted top to bottom by dragging its handle: while it moves, the list makes
 * room where it would land. Things of the `accept` types can also be dropped on it. Without
 * `handleRef` on an element, or with `fixed`, the item itself does not move but others still sort
 * around it.
 */
export function useSortItem<E extends HTMLElement>({
  id,
  index,
  type,
  accept,
  fixed = false,
}: {
  id: string;
  index: number;
  type: string;
  accept: string[];
  fixed?: boolean;
}) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ref = useRef<E>(null);
  const { handleRef, isDragging, isDropTarget } = useSortable({
    id,
    index,
    type,
    accept,
    element: ref,
    disabled: { draggable: fixed },
    collisionDetector: nearestPlace,
    transition: reduced ? null : undefined,
  });
  const { source } = useDragOperation();
  return {
    ref,
    handleRef,
    isDragging,
    over: isDropTarget,
    dragging: source ? draggingOf(source) : null,
    onClickCapture: useClickGuard(),
  };
}
