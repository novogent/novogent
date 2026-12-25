/**
 * The app's own page for "Show the screen", one on every screen: the person takes a part of the
 * still picture or a window, marks or blurs it, and only the finished picture leaves this page.
 */
import { directionOf } from "@novogent/i18n/languages";

import { element, make } from "../shared/page.ts";
import type { ScreenPicture, ScreenState, ScreenWindow } from "../shared/screen.ts";
import { boxOf, Corners, type Pair, type Point } from "./corners.ts";
import {
  arrowHead,
  blurred,
  canvasPixels,
  fit,
  wholePixels,
  type Mark,
  type Tool,
} from "./picture.ts";

interface ScreenBridge {
  state(): Promise<ScreenState | null>;
  ready(): void;
  chosen(): void;
  windows(): Promise<ScreenWindow[]>;
  /** The window at full size, or null when it closed meanwhile, which ends the step. */
  window(id: string): Promise<ScreenPicture | null>;
  use(png: Uint8Array): void;
  cancel(): void;
}

declare global {
  interface Window {
    novogentScreen?: ScreenBridge;
  }
}

/** The largest file a message takes. */
const LARGEST_BYTES = 25 * 1024 * 1024;
/** How far an arrow key moves the crosshair, in pixels of the page; with Shift, and without. */
const STEP = { fine: 2, usual: 20 };
/** An area thinner than this shows nothing, so the person takes it again. */
const THINNEST = 8;
const ARROWS: Readonly<Record<string, Point>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

function contextOf(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("This window cannot draw");
  return context;
}

/** A canvas that holds `picture`, pixel for pixel. */
function canvasOf(picture: ScreenPicture, canvas = document.createElement("canvas")) {
  canvas.width = picture.width;
  canvas.height = picture.height;
  contextOf(canvas).putImageData(
    new ImageData(canvasPixels(picture), picture.width, picture.height),
    0,
    0,
  );
  return canvas;
}

function place(it: HTMLElement, { x, y }: Point, size?: { width: number; height: number }): void {
  it.style.left = `${x}px`;
  it.style.top = `${y}px`;
  if (!size) return;
  it.style.width = `${size.width}px`;
  it.style.height = `${size.height}px`;
}

const png = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no picture"))), "image/png"),
  );

/** The drawing as a file a message takes: a picture too large for one is halved until it fits. */
async function fileOf(drawing: HTMLCanvasElement): Promise<Uint8Array> {
  let canvas = drawing;
  let blob = await png(canvas);
  while (blob.size > LARGEST_BYTES) {
    const half = document.createElement("canvas");
    half.width = Math.ceil(canvas.width / 2);
    half.height = Math.ceil(canvas.height / 2);
    contextOf(half).drawImage(canvas, 0, 0, half.width, half.height);
    canvas = half;
    blob = await png(canvas);
  }
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Has the pointer and the keyboard set corners on `surface`. `moved` draws what stands so far, with
 * the crosshair while the keyboard leads, and `taken` gets both corners.
 */
function follow(
  surface: HTMLElement,
  corners: Corners,
  { moved, taken, said }: { moved(keys: boolean): void; taken(pair: Pair): void; said(): void },
): void {
  const at = (event: PointerEvent): Point => {
    const { left, top } = surface.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  };
  const end = (pair: Pair | null, keys: boolean) => {
    moved(keys);
    if (pair) taken(pair);
  };
  surface.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    surface.setPointerCapture(event.pointerId);
    end(corners.press(at(event)), false);
  });
  surface.addEventListener("pointermove", (event) => {
    corners.move(at(event));
    moved(false);
  });
  surface.addEventListener("pointerup", (event) => end(corners.release(at(event)), false));
  surface.addEventListener("pointercancel", () => {
    corners.clear();
    moved(false);
  });
  surface.addEventListener("keydown", (event) => {
    const way = ARROWS[event.key];
    if (way) {
      const step = event.shiftKey ? STEP.fine : STEP.usual;
      corners.move({ x: corners.at.x + way.x * step, y: corners.at.y + way.y * step });
      event.preventDefault();
      return moved(true);
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    if (event.repeat) return;
    const pair = corners.mark();
    if (!pair) said();
    end(pair, true);
  });
}

async function start(bridge: ScreenBridge): Promise<void> {
  const state = await bridge.state();
  if (!state) return;
  const t = (key: string) => state.strings[key] ?? key;
  document.documentElement.lang = state.language;
  document.documentElement.dir = directionOf(state.language);

  const page = element("page", HTMLElement);
  const pick = element("pick", HTMLElement);
  const surface = element("surface", HTMLDivElement);
  const still = element("still", HTMLCanvasElement);
  const dim = element("dim", HTMLDivElement);
  const area = element("area", HTMLDivElement);
  const cross = element("cross", HTMLDivElement);
  const whole = element("whole", HTMLButtonElement);
  const choose = element("choose", HTMLButtonElement);
  const windows = element("windows", HTMLElement);
  const windowsSaid = element("windows-said", HTMLParagraphElement);
  const windowsList = element("windows-list", HTMLUListElement);
  const back = element("back", HTMLButtonElement);
  const edit = element("edit", HTMLElement);
  const stage = element("stage", HTMLDivElement);
  const drawing = element("drawing", HTMLCanvasElement);
  const pen = element("pen", HTMLDivElement);
  const undo = element("undo", HTMLButtonElement);
  const use = element("use", HTMLButtonElement);
  const said = element("said", HTMLParagraphElement);

  document.title = t("show");
  for (const [id, key] of [
    ["title", "show"],
    ["hint", "hint"],
    ["whole", state.picked ? "wholePicture" : "whole"],
    ["choose", "window"],
    ["cancel", "cancel"],
    ["windows-title", "windowTitle"],
    ["back", "back"],
    ["note", "note"],
    ["tools", "tool"],
    ["tool-box", "box"],
    ["tool-arrow", "arrow"],
    ["tool-blur", "blur"],
    ["undo", "undo"],
    ["discard", "cancel"],
    ["use", "use"],
  ] as const)
    element(id, HTMLElement).textContent = t(key);
  surface.setAttribute("aria-label", t("screen"));
  drawing.setAttribute("aria-label", t("picture"));
  choose.hidden = state.picked;

  const cornerSet = () => {
    said.textContent = t("corner");
  };

  /** The picture that is marked, without its marks, and the marks in its own pixels. */
  let base: HTMLCanvasElement | null = null;
  const marks: Mark[] = [];
  let shown = { width: 1, height: 1, scale: 1 };

  const tool = (): Tool => {
    const checked = document.querySelector<HTMLInputElement>("input[name=tool]:checked")?.value;
    return checked === "arrow" || checked === "blur" ? checked : "box";
  };
  const token = (name: string) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  const drawMark = (context: CanvasRenderingContext2D, mark: Mark) => {
    const { from, to } = mark;
    const box = boxOf(mark);
    if (mark.tool === "blur") {
      const { x, y, width, height } = wholePixels(box, drawing);
      const left = blurred(context.getImageData(x, y, width, height).data, width, height);
      const small = document.createElement("canvas");
      small.width = left.width;
      small.height = left.height;
      contextOf(small).putImageData(new ImageData(left.data, left.width, left.height), 0, 0);
      context.drawImage(small, x, y, width, height);
      return;
    }
    const line = new Path2D();
    if (mark.tool === "box") line.rect(box.x, box.y, box.width, box.height);
    else {
      const [one, other] = arrowHead(mark, 16 / shown.scale);
      line.moveTo(from.x, from.y);
      line.lineTo(to.x, to.y);
      line.moveTo(one.x, one.y);
      line.lineTo(to.x, to.y);
      line.lineTo(other.x, other.y);
    }
    context.lineCap = "round";
    context.lineJoin = "round";
    // The light edge keeps a mark in sight on a ground of its own colour.
    for (const [width, colour] of [
      [7, "--ng-danger-ink"],
      [4, "--ng-danger"],
    ] as const) {
      context.lineWidth = width / shown.scale;
      context.strokeStyle = token(colour);
      context.stroke(line);
    }
  };

  const draw = (open: Mark | null = null) => {
    if (!base) return;
    const context = contextOf(drawing);
    context.drawImage(base, 0, 0);
    for (const mark of marks) drawMark(context, mark);
    if (open) drawMark(context, open);
    undo.disabled = marks.length === 0;
  };

  /** Fits the drawing into the window at no more than its own size on the screen. */
  const lay = () => {
    if (!base) return;
    const room = { width: stage.clientWidth, height: stage.clientHeight };
    shown = fit(base, room, 1 / window.devicePixelRatio);
    drawing.style.width = `${shown.width}px`;
    drawing.style.height = `${shown.height}px`;
    draw();
  };

  const mark = (picture: HTMLCanvasElement) => {
    bridge.chosen();
    base = picture;
    drawing.width = picture.width;
    drawing.height = picture.height;
    pick.hidden = true;
    windows.hidden = true;
    edit.hidden = false;
    lay();
    use.focus();
  };

  const picture = canvasOf(state.picture, still);
  const layStill = () => {
    const at = fit(picture, { width: window.innerWidth, height: window.innerHeight });
    place(still, at, at);
    return at;
  };
  const corners = new Corners(() => ({ width: window.innerWidth, height: window.innerHeight }));
  const cut = (pair: Pair) => {
    const at = layStill();
    const box = boxOf(pair);
    const part = wholePixels(
      {
        x: (box.x - at.x) / at.scale,
        y: (box.y - at.y) / at.scale,
        width: box.width / at.scale,
        height: box.height / at.scale,
      },
      picture,
    );
    // Measured in the picture, which may leave a margin on the screen that shows nothing either.
    if (Math.min(part.width, part.height) * at.scale < THINNEST) return;
    const crop = document.createElement("canvas");
    crop.width = part.width;
    crop.height = part.height;
    contextOf(crop).drawImage(picture, -part.x, -part.y);
    mark(crop);
  };
  follow(surface, corners, {
    moved: (keys) => {
      const { from, at } = corners;
      area.hidden = from === null;
      dim.hidden = from !== null;
      cross.hidden = !keys;
      if (keys) place(cross, at);
      if (!from) return;
      const box = boxOf({ from, to: at });
      place(area, box, box);
    },
    taken: cut,
    said: cornerSet,
  });

  const inPicture = ({ x, y }: Point): Point => ({ x: x / shown.scale, y: y / shown.scale });
  const pens = new Corners(() => shown);
  const markOf = ({ from, to }: Pair): Mark => ({
    tool: tool(),
    from: inPicture(from),
    to: inPicture(to),
  });
  follow(drawing, pens, {
    moved: (keys) => {
      pen.hidden = !keys;
      if (keys) place(pen, pens.at);
      if (pens.from) draw(markOf({ from: pens.from, to: pens.at }));
    },
    taken: (pair) => {
      marks.push(markOf(pair));
      draw();
      said.textContent = t("drawn");
    },
    said: cornerSet,
  });

  const takeBack = () => {
    if (pens.from) pens.clear();
    else if (!marks.pop()) return;
    draw();
    said.textContent = t("undone");
  };

  const showWindows = async () => {
    pick.hidden = true;
    windows.hidden = false;
    windowsList.replaceChildren();
    windowsSaid.textContent = t("looking");
    back.focus();
    const list = await bridge.windows();
    windowsSaid.textContent = list.length ? "" : t("noWindows");
    windowsList.replaceChildren(
      ...list.map((each) => {
        const small = canvasOf(each.picture);
        small.className = "h-24 w-full rounded-lg object-contain";
        const name = make("span", "block w-full truncate text-footnote", each.name);
        const button = make(
          "button",
          "pressable flex w-full flex-col gap-2 rounded-2xl bg-fill-1 p-3 text-start hover:bg-fill-2",
          small,
          name,
        );
        button.type = "button";
        button.title = each.name;
        button.addEventListener("click", async () => {
          for (const other of windowsList.querySelectorAll("button")) other.disabled = true;
          const taken = await bridge.window(each.id);
          if (taken) mark(canvasOf(taken));
        });
        return make("li", "min-w-0", button);
      }),
    );
  };

  whole.addEventListener("click", () => mark(picture));
  choose.addEventListener("click", () => void showWindows());
  back.addEventListener("click", () => {
    windows.hidden = true;
    pick.hidden = false;
    surface.focus();
  });
  undo.addEventListener("click", takeBack);
  use.addEventListener("click", async () => {
    use.disabled = true;
    draw();
    // Nothing in it tells the app that no picture could be made.
    bridge.use(await fileOf(drawing).catch(() => new Uint8Array()));
  });
  for (const id of ["cancel", "discard"])
    element(id, HTMLButtonElement).addEventListener("click", () => bridge.cancel());
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") bridge.cancel();
    if (event.key === "z" && (event.metaKey || event.ctrlKey) && !edit.hidden) {
      event.preventDefault();
      takeBack();
    }
  });
  window.addEventListener("resize", () => {
    layStill();
    lay();
  });

  page.hidden = false;
  layStill();
  corners.move({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
  surface.focus();
  bridge.ready();
}

if (window.novogentScreen) void start(window.novogentScreen);
