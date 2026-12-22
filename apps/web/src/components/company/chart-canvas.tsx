import { directionOf, useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Maximize, Minus, Plus, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 1.5;
/** The least a chart opens at, so its words stay readable; a wider chart opens scrolled instead. */
const OPEN_ZOOM = 0.75;
const STEP = 1.2;
/** Room around the chart inside the canvas, and the room the floating panel takes, in rem. */
const PAD = 2.5;
const PANEL_ROOM = 18.75 + 0.75;
/** How far a mouse press moves, in px, before it drags the chart instead of pressing a card. */
const DRAG_SLOP = 4;

const clamp = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
const remPx = () => Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Where to scroll once a new zoom is drawn: a point kept in place, or the chart's middle. */
type Settle = { left: number; top: number } | "center";

export type CanvasPanel = {
  /** The panel's accessible name. */
  label: string;
  content: ReactNode;
  onClose: () => void;
};

/**
 * A chart larger than the page, on a dotted ground that moves every way: a trackpad, a wheel, the
 * arrow keys and a finger scroll it, a mouse drags it, Ctrl or ⌘ with the wheel (a trackpad pinch)
 * zooms around the pointer, and its buttons zoom and fit. It opens at full size, or smaller down to
 * `OPEN_ZOOM` to fit its width. `panel` floats over its end, the chart keeps clear of it, and
 * Escape closes it; `reveal` selects the element in the chart to bring into view beside the panel.
 */
export function ChartCanvas({
  label,
  panel,
  reveal,
  children,
}: {
  label: string;
  panel: CanvasPanel | null;
  reveal: string | null;
  children: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const scroller = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState<number | null>(null);
  const [opened, setOpened] = useState(1);
  const [dragging, setDragging] = useState(false);
  // The latest zoom asked for, read by handlers that run before React draws it.
  const asked = useRef<number | null>(null);
  const settle = useRef<Settle | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);
  const moved = useRef(false);

  const rem = remPx();
  const pad = PAD * rem;
  const open = panel !== null;
  const room = open ? PANEL_ROOM * rem : 0;

  useLayoutEffect(() => {
    const element = world.current;
    if (!element) return;
    // Offsets ignore the scale, so this is the chart's own size whatever the zoom.
    const measure = () => setSize({ w: element.offsetWidth, h: element.offsetHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const show = useCallback((next: number, then: Settle) => {
    asked.current = next;
    settle.current = then;
    setZoom(next);
  }, []);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element || !size || asked.current !== null) return;
    const first = Math.min(1, Math.max(OPEN_ZOOM, (element.clientWidth - 2 * pad) / size.w));
    setOpened(first);
    show(first, "center");
  }, [size, pad, show]);

  /** Where the chart's top-left corner sits in the scrolled content at `scale`. */
  const origin = useCallback(
    (scale: number, width: number) => {
      const free = width - 2 * pad - room - (size?.w ?? 0) * scale;
      return { x: pad + Math.max(0, free / 2), y: pad };
    },
    [size, pad, room],
  );

  useLayoutEffect(() => {
    const element = scroller.current;
    const next = settle.current;
    if (!element || zoom === null || !next) return;
    settle.current = null;
    if (next === "center") {
      element.scrollLeft = (element.scrollWidth - element.clientWidth) / 2;
      element.scrollTop = 0;
    } else {
      element.scrollLeft = next.left;
      element.scrollTop = next.top;
    }
  }, [zoom]);

  const zoomTo = useCallback(
    (target: number, focus?: { x: number; y: number }) => {
      const element = scroller.current;
      const from = asked.current;
      if (!element || from === null || !size) return;
      const to = clamp(target);
      if (to === from) return;
      // A zoom keeps the point under the pointer, or the middle of the open view, where it is.
      const fx = focus?.x ?? (element.clientWidth - room) / 2;
      const fy = focus?.y ?? element.clientHeight / 2;
      const pending = settle.current;
      const scroll =
        pending && pending !== "center"
          ? pending
          : { left: element.scrollLeft, top: element.scrollTop };
      const before = origin(from, element.clientWidth);
      const after = origin(to, element.clientWidth);
      const x = (scroll.left + fx - before.x) / from;
      const y = (scroll.top + fy - before.y) / from;
      show(to, { left: x * to + after.x - fx, top: y * to + after.y - fy });
    },
    [size, room, origin, show],
  );

  const fit = () => {
    const element = scroller.current;
    if (!element || !size) return;
    const across = (element.clientWidth - 2 * pad - room) / size.w;
    const down = (element.clientHeight - 2 * pad) / size.h;
    show(clamp(Math.min(1, across, down)), "center");
  };

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    // A trackpad pinch arrives as a wheel with Ctrl held.
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const box = element.getBoundingClientRect();
      zoomTo((asked.current ?? 1) * Math.exp(-event.deltaY * 0.01), {
        x: event.clientX - box.left,
        y: event.clientY - box.top,
      });
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [zoomTo]);

  useEffect(() => {
    if (!reveal) return;
    world.current?.querySelector(reveal)?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: still() ? "auto" : "smooth",
    });
  }, [reveal, open]);

  const close = () => {
    if (!panel) return;
    const card = reveal ? world.current?.querySelector<HTMLElement>(reveal) : null;
    panel.onClose();
    card?.focus({ preventScroll: true });
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    moved.current = false;
    // A finger and a pen scroll the box natively; only a mouse drags it.
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const element = event.currentTarget;
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: element.scrollLeft,
      top: element.scrollTop,
    };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!moved.current && Math.hypot(dx, dy) < DRAG_SLOP) return;
    const element = event.currentTarget;
    if (!moved.current) {
      moved.current = true;
      element.setPointerCapture(event.pointerId);
      setDragging(true);
    }
    element.scrollLeft = start.left - dx;
    element.scrollTop = start.top - dy;
  };
  const onPointerEnd = () => {
    drag.current = null;
    setDragging(false);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && panel) {
      close();
      event.stopPropagation();
      return;
    }
    if (event.target !== scroller.current || event.ctrlKey || event.metaKey || event.altKey) return;
    const from = asked.current ?? 1;
    if (event.key === "+" || event.key === "=") zoomTo(from * STEP);
    else if (event.key === "-") zoomTo(from / STEP);
    else if (event.key === "0") fit();
    else return;
    event.preventDefault();
  };

  const scale = zoom ?? 1;
  const shown = size ? { w: size.w * scale, h: size.h * scale } : null;
  return (
    // Escape closes the panel from any control inside the canvas, the panel's own included.
    <div className="relative" onKeyDown={onKeyDown}>
      <div
        ref={scroller}
        role="region"
        aria-label={label}
        // Focusable, so the arrow keys move it and the zoom keys reach it.
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={(event) => {
          if (!moved.current) return;
          moved.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
        onDragStart={(event) => event.preventDefault()}
        // Panning and zooming count from the left in every language; the members keep their own way.
        dir="ltr"
        className={cn(
          // Its height is the chart's at the zoom it opened at, so a zoom never moves the page,
          // and never more than leaves the page's title above it in view.
          "h-[clamp(20rem,var(--chart-h),calc(var(--ng-pane-h)-9rem))] overflow-auto overscroll-x-contain rounded-3xl bg-[radial-gradient(var(--color-line-strong)_1px,transparent_1.5px)] bg-size-[1.25rem_1.25rem] bg-local ring-1 ring-line ring-inset",
          dragging ? "cursor-grabbing select-none" : "cursor-grab",
        )}
        style={{
          ["--chart-h" as string]: size ? `${size.h * opened + 2 * pad}px` : "20rem",
          scrollPaddingBlock: pad,
          scrollPaddingInlineStart: pad,
          scrollPaddingInlineEnd: room + pad,
        }}
      >
        <div
          className="flex min-h-full min-w-full justify-center"
          style={{
            width: shown ? shown.w + 2 * pad + room : undefined,
            height: shown ? shown.h + 2 * pad : undefined,
            padding: pad,
            paddingInlineEnd: pad + room,
          }}
        >
          <div
            className="relative shrink-0"
            style={shown ? { width: shown.w, height: shown.h } : undefined}
          >
            <div
              ref={world}
              className="absolute start-0 top-0 w-max origin-top-left"
              style={{
                transform: `scale(${scale})`,
                visibility: zoom === null ? "hidden" : undefined,
              }}
            >
              <div dir={directionOf(i18n.language)}>{children}</div>
            </div>
          </div>
        </div>
      </div>
      <div
        role="group"
        aria-label={t("company.organization.canvas.controls")}
        className="absolute start-3 bottom-3 flex items-center gap-0.5 rounded-full bg-elevated p-1 shadow-float"
      >
        <IconButton
          size="md"
          label={t("company.organization.canvas.zoomOut")}
          disabled={scale <= MIN_ZOOM}
          onClick={() => zoomTo(scale / STEP)}
        >
          <Minus aria-hidden />
        </IconButton>
        <span
          aria-live="polite"
          className="min-w-11 text-center text-footnote text-ink-2 tabular-nums"
        >
          {t("company.organization.canvas.zoomLevel", { percent: Math.round(scale * 100) })}
        </span>
        <IconButton
          size="md"
          label={t("company.organization.canvas.zoomIn")}
          disabled={scale >= MAX_ZOOM}
          onClick={() => zoomTo(scale * STEP)}
        >
          <Plus aria-hidden />
        </IconButton>
        <span aria-hidden className="mx-1 h-5 w-px bg-line" />
        <IconButton size="md" label={t("company.organization.canvas.fit")} onClick={fit}>
          <Maximize aria-hidden />
        </IconButton>
      </div>
      {panel ? (
        <div className="pointer-events-none absolute inset-y-3 end-3 flex w-75 flex-col">
          <aside
            aria-label={panel.label}
            className="pointer-events-auto relative max-h-full overflow-y-auto rounded-3xl bg-elevated p-5 shadow-float"
          >
            <IconButton
              size="sm"
              variant="soft"
              label={t("common.close")}
              onClick={close}
              className="absolute end-3 top-3"
            >
              <X aria-hidden />
            </IconButton>
            {panel.content}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
