import { Press } from "../shared/press.ts";

/** A page may first ask its server something (where a file is) over a slow connection. */
const WITHIN_MS = 30_000;
/** A window answers its press at once, as Chromium's own pop-up rule has it. */
const WINDOW_WITHIN_MS = 5_000;
/** A mouse button's release and its click, or a key and the click it makes, are one press. */
const ONE_PRESS_MS = 1_000;

type Pressed = Pick<Event, "isTrusted" | "type" | "timeStamp"> & { repeat?: boolean };

/** What a document sees of a press in it. A click alone is a screen reader's. */
const EVENTS = ["pointerup", "keydown", "click"] as const;

/**
 * Lets a document start what reaches beyond its window (another company's window, the browser, the
 * login item, an update, a file on this computer) only as the answer to a press in that document.
 * The preload hears the events itself, so a page's script cannot make one up, and neither the page
 * nor a frame in it hears the other's.
 */
export class PressGate {
  private readonly press = new Press();
  private readonly onPress: () => void;
  private heard = -Infinity;

  constructor(target: Pick<EventTarget, "addEventListener">, onPress: () => void) {
    this.onPress = onPress;
    for (const type of EVENTS)
      target.addEventListener(type, (event) => this.hear(event as Event & Pressed), true);
  }

  hear(event: Pressed): void {
    if (!event.isTrusted || event.repeat) return;
    if (event.type === "click" && event.timeStamp - this.heard <= ONE_PRESS_MS) return;
    this.heard = event.timeStamp;
    this.press.note(event.timeStamp);
    this.onPress();
  }

  /** Runs `act` once for a press; without one it answers `refused`. */
  once<T, R>(act: () => T, refused: R, now = performance.now()): T | R {
    return this.press.take(now, WITHIN_MS) ? act() : refused;
  }

  /** Runs `act`, which opens a window, once for a press just before it; else it answers null. */
  forWindow<T>(act: () => T, now = performance.now()): T | null {
    return this.press.take(now, WINDOW_WITHIN_MS) ? act() : null;
  }

  /** Runs `act` while the person is using the page, for a control that repeats, such as a drag. */
  while(act: () => void, now = performance.now()): void {
    if (this.press.recent(now, WITHIN_MS)) act();
  }
}
