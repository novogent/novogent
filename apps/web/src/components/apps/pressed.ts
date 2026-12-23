/**
 * Whether the person pressed something in this page or in a frame of it just now. A page somebody
 * else wrote asks for what only a person does (a move, a photo) on a press; a browser that cannot
 * tell lets it through.
 */
export const isPressed = () => navigator.userActivation?.isActive !== false;

/** How long a press counts in every browser engine (5 s), and a little more. */
const PRESS_MS = 5_200;
/** The last press in Novogent's own page. The one that loaded this module came before it. */
let ownPress = performance.now();
for (const type of ["pointerdown", "pointerup", "mousedown", "touchend", "keydown"])
  window.addEventListener(
    type,
    (event) => {
      if (event.isTrusted) ownPress = performance.now();
    },
    { capture: true, passive: true },
  );

/**
 * Whether the person pressed something inside `frame` just now. The browser counts a press in a
 * frame for the page around it, and says of neither where it was; Novogent's own presses, such as
 * the one that opened the frame, are the ones it hears itself. After one of those the answer waits
 * until it counts no more: a press that still counts then came later, inside a frame.
 */
export async function isPressedIn(frame: HTMLIFrameElement | null): Promise<boolean> {
  if (!frame || !isPressed()) return false;
  if (!navigator.userActivation) return true;
  const focused = document.activeElement;
  if (focused instanceof HTMLIFrameElement && focused !== frame) return false;
  const own = ownPress;
  const wait = own + PRESS_MS - performance.now();
  if (wait > 0) {
    await new Promise((resolve) => setTimeout(resolve, wait));
    if (ownPress !== own || !isPressed()) return false;
  }
  return frame.isConnected;
}
