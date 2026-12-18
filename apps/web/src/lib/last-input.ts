/** Keys that move nothing on their own: modifiers, and what on-screen keyboards and IMEs send. */
const QUIET_KEYS = new Set([
  "Shift",
  "Control",
  "Alt",
  "Meta",
  "CapsLock",
  "Unidentified",
  "Process",
]);

let started = false;

/**
 * Keeps `data-input` on html at how the person last worked the app: `pointer` after a press (touch,
 * pen or mouse), `keyboard` after a key. index.css draws focus rings only while it is not `pointer`,
 * except in a text field.
 */
export function trackLastInput(): void {
  if (started) return;
  started = true;
  const root = document.documentElement;
  const set = (input: "pointer" | "keyboard") => {
    if (root.dataset.input !== input) root.dataset.input = input;
  };
  window.addEventListener("pointerdown", () => set("pointer"), { capture: true, passive: true });
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.metaKey || event.ctrlKey || QUIET_KEYS.has(event.key)) return;
      set("keyboard");
    },
    { capture: true },
  );
}
