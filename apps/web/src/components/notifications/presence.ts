import { PresenceTracker } from "@novogent/core";

import { parting } from "@/utils/orpc";

import { deviceState, onDeviceChange } from "./device";

/** This tab, until it is closed or reloaded. */
const tab = `${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;

const inFront = () => document.visibilityState === "visible" && document.hasFocus();

let tracker: PresenceTracker | null = null;

/**
 * Starts telling the server where the person is (packages/core's presence model), from this
 * tab's input, focus and visibility. Every tab does, with notifications on or not. Returns the
 * tracker the app frame tells which chat is on screen.
 */
export function startPresence(): PresenceTracker {
  if (tracker) return tracker;
  const presence = new PresenceTracker({
    tab,
    front: inFront(),
    send: (message) => void parting.notifications.presence(message).catch(() => undefined),
  });
  tracker = presence;
  const touch = () => presence.touch();
  for (const type of ["pointerdown", "keydown", "wheel", "touchstart"] as const) {
    window.addEventListener(type, touch, { passive: true, capture: true });
  }
  const front = () => presence.setFront(inFront());
  window.addEventListener("focus", front);
  window.addEventListener("blur", front);
  document.addEventListener("visibilitychange", front);
  // Closed, reloaded or put away: the server forgets the tab now, or after 50 s if this is lost.
  window.addEventListener("pagehide", () => presence.leave());
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) presence.start();
  });
  // Opening the app from a notification is a touch, though the tap was outside the page.
  navigator.serviceWorker?.addEventListener("message", (event: MessageEvent<unknown>) => {
    if (isOpenMessage(event.data)) presence.touch();
  });
  presence.setDevice(deviceState().device ?? null);
  onDeviceChange(() => presence.setDevice(deviceState().device ?? null));
  presence.start();
  return presence;
}

/** A clicked notification, as the service worker passes it on (public/push-worker.js), by its tap's id. */
export function isOpenMessage(
  data: unknown,
): data is { type: "novogent:open"; href: string; id?: string } {
  if (typeof data !== "object" || data === null) return false;
  const id = Reflect.get(data, "id");
  return (
    Reflect.get(data, "type") === "novogent:open" &&
    typeof Reflect.get(data, "href") === "string" &&
    (id === undefined || typeof id === "string")
  );
}
