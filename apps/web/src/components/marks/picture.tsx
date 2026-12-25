import { drawnPlace, type MarkPlace } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

import { CommentButton, MarkPin, type FileMarks } from "./marking";

/** How long a finger rests before it draws a box instead of scrolling, and how far it may drift. */
const HOLD_MS = 350;
const DRIFT_PX = 10;
/** How far an arrow key moves the pin, as a part of the picture, and with Shift. */
const STEP = 0.02;
const LEAP = 0.1;

interface Spot {
  x: number;
  y: number;
}
interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
const inside = (value: number) => Math.min(1, Math.max(0, value));
const share = (value: number) => `${value * 100}%`;
const percent = (value: number) => Math.round(value * 100);

/**
 * Comments on a picture: `button` turns the marking on, and `overlay`, which stands right after the
 * `<img>` inside a `relative` box, draws the pins and takes a press or a drag while it is on.
 */
export function usePictureMarks(
  marks: FileMarks | null,
  name: string,
): { button: ReactNode; overlay: ReactNode } {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  if (!marks) return { button: null, overlay: null };
  return {
    button: (
      <CommentButton
        marks={marks}
        hint={t("files.marks.pictureHint")}
        pressed={picking}
        onPress={() => setPicking((now) => !now)}
      />
    ),
    overlay: (
      <PictureLayer
        marks={marks}
        name={name}
        picking={picking}
        onPicked={() => setPicking(false)}
      />
    ),
  };
}

function PictureLayer({
  marks,
  name,
  picking,
  onPicked,
}: {
  marks: FileMarks;
  name: string;
  picking: boolean;
  onPicked: () => void;
}) {
  const layer = useRef<HTMLSpanElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  useLayoutEffect(() => {
    const picture = layer.current?.previousElementSibling;
    if (!(picture instanceof HTMLImageElement)) return;
    const measure = () =>
      setBox((now) => {
        const {
          offsetLeft: left,
          offsetTop: top,
          offsetWidth: width,
          offsetHeight: height,
        } = picture;
        const same =
          now?.left === left && now.top === top && now.width === width && now.height === height;
        return same ? now : { left, top, width, height };
      });
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(picture);
    // The picture keeps its size while the room around it moves it.
    if (picture.parentElement) sizes.observe(picture.parentElement);
    picture.addEventListener("load", measure);
    return () => {
      sizes.disconnect();
      picture.removeEventListener("load", measure);
    };
  }, []);
  const ready = box !== null && box.width > 0;
  return (
    <span ref={layer} className="pointer-events-none absolute block" style={box ?? undefined}>
      {ready
        ? marks.marks.map((mark) => {
            const { place } = mark;
            const at = place.kind === "point" || place.kind === "box" ? place : { x: 0, y: 0 };
            return (
              <span key={mark.id} className="contents">
                {place.kind === "box" ? <Outline place={place} /> : null}
                <MarkPin
                  mark={mark}
                  marks={marks}
                  className="pointer-events-auto -mt-6"
                  // The pin's square corner is its tip; near the top edge it stays in view.
                  style={{ left: share(at.x), top: `max(1.5rem, ${share(at.y)})` }}
                />
              </span>
            );
          })
        : null}
      {ready && picking ? <Stage marks={marks} name={name} onPicked={onPicked} /> : null}
    </span>
  );
}

function Outline({ place: { x, y, w, h } }: { place: Extract<MarkPlace, { kind: "box" }> }) {
  return (
    <span
      aria-hidden
      className="absolute block rounded-sm ring-2 ring-accent outline-2 outline-elevated"
      style={{ left: share(x), top: share(y), width: share(w), height: share(h) }}
    />
  );
}

/** The picture as one control: a press marks a spot, a drag an area, and the arrow keys move a pin. */
function Stage({
  marks,
  name,
  onPicked,
}: {
  marks: FileMarks;
  name: string;
  onPicked: () => void;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLButtonElement>(null);
  const helpId = useId();
  const [drag, setDrag] = useState<{ from: Spot; to: Spot } | null>(null);
  const [pin, setPin] = useState<Spot | null>(null);
  const press = useRef<{ x: number; y: number; drawing: boolean; timer: number } | null>(null);

  useEffect(() => {
    const stage = ref.current;
    stage?.focus({ preventScroll: true });
    // Only a listener that is not passive keeps the page still under a finger that draws.
    const still = (event: TouchEvent) => {
      if (press.current?.drawing) event.preventDefault();
    };
    stage?.addEventListener("touchmove", still, { passive: false });
    return () => {
      stage?.removeEventListener("touchmove", still);
      window.clearTimeout(press.current?.timer);
    };
  }, []);

  const spotOf = (x: number, y: number): Spot => {
    const frame = ref.current?.getBoundingClientRect();
    if (!frame) return { x: 0, y: 0 };
    return {
      x: inside((x - frame.left) / frame.width),
      y: inside((y - frame.top) / frame.height),
    };
  };
  const commit = (place: MarkPlace) => {
    if (marks.add("", place)) onPicked();
  };
  const drop = () => {
    window.clearTimeout(press.current?.timer);
    press.current = null;
    setDrag(null);
  };

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || !event.isPrimary) return;
    const { clientX: x, clientY: y } = event;
    const touch = event.pointerType === "touch";
    if (!touch) event.currentTarget.setPointerCapture(event.pointerId);
    const from = spotOf(x, y);
    const begin = () => {
      if (press.current) press.current.drawing = true;
      setDrag({ from, to: from });
    };
    press.current = {
      x,
      y,
      drawing: false,
      timer: touch ? window.setTimeout(begin, HOLD_MS) : 0,
    };
    setPin(null);
    if (!touch) begin();
  };
  const onPointerMove = (event: PointerEvent) => {
    const { clientX: x, clientY: y } = event;
    const now = press.current;
    if (!now) return;
    if (now.drawing) setDrag((held) => held && { from: held.from, to: spotOf(x, y) });
    else if (Math.hypot(x - now.x, y - now.y) > DRIFT_PX) drop();
  };
  const onPointerUp = (event: PointerEvent) => {
    const now = press.current;
    if (!now) return;
    const to = spotOf(event.clientX, event.clientY);
    const from = spotOf(now.x, now.y);
    drop();
    commit(now.drawing ? drawnPlace(from, to) : { kind: "point", ...from });
  };
  // A press ends in a click too, which counts one; the keyboard's counts none.
  const onClick = (event: MouseEvent) => {
    event.stopPropagation();
    if (event.detail === 0) commit({ kind: "point", ...(pin ?? { x: 0.5, y: 0.5 }) });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      // Only the marking ends; the picture stays open.
      event.preventDefault();
      event.stopPropagation();
      onPicked();
      return;
    }
    const by = event.shiftKey ? LEAP : STEP;
    const across = event.key === "ArrowLeft" ? -by : event.key === "ArrowRight" ? by : 0;
    const down = event.key === "ArrowUp" ? -by : event.key === "ArrowDown" ? by : 0;
    if (!across && !down) return;
    event.preventDefault();
    setPin((now) => {
      const at = now ?? { x: 0.5, y: 0.5 };
      return { x: inside(at.x + across), y: inside(at.y + down) };
    });
  };

  const drawn = drag && drawnPlace(drag.from, drag.to);
  return (
    <>
      <button
        ref={ref}
        type="button"
        data-picture-stage
        aria-label={t("files.marks.stage", { name })}
        aria-describedby={helpId}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={drop}
        onContextMenu={(event) => event.preventDefault()}
        onClick={onClick}
        onKeyDown={onKeyDown}
        className="pointer-events-auto absolute inset-0 cursor-crosshair rounded-lg ring-2 ring-accent outline-none select-none ring-inset focus-visible:ring-4"
        style={{ WebkitTouchCallout: "none" }}
      />
      {drawn?.kind === "box" ? <Outline place={drawn} /> : null}
      {pin ? (
        <span
          aria-hidden
          className="absolute -mt-6 size-6 rounded-full rounded-es-none bg-accent ring-2 ring-elevated"
          style={{ left: share(pin.x), top: share(pin.y) }}
        />
      ) : null}
      <span
        id={helpId}
        className="absolute inset-x-2 bottom-2 mx-auto block w-fit max-w-full rounded-lg bg-elevated px-3 py-1.5 text-center text-footnote text-ink shadow-float"
      >
        <span className="pointer-coarse:hidden">{t("files.marks.stageHelp")}</span>
        <span className="hidden pointer-coarse:inline">{t("files.marks.stageHelpTouch")}</span>
      </span>
      <span role="status" className="sr-only">
        {pin ? t("files.marks.spot", { x: percent(pin.x), y: percent(pin.y) }) : ""}
      </span>
    </>
  );
}
