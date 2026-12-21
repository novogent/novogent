import { PresenceTracker } from "@novogent/core";

import { parting } from "@/utils/orpc";

import { deviceState, onDeviceChange } from "./device";

const inFront = () => document.visibilityState === "visible" && document.hasFocus();

/**
 * Starts telling the server where the person is (packages/core's presence model), from this
 * tab's input, focus and visibility. Every tab does, with notifications on or not. Returns the
 * tracker the app frame tells which chat is on screen.
 */
export function startPresence() {
  const controller = new AbortController();
  const { signal } = controller;
  const presence = new PresenceTracker({
    tab: `${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`,
    front: inFront(),
    send: (message) => void parting.notifications.presence(message).catch(() => undefined),
  });
  const touch = () => presence.touch();
  for (const type of ["pointerdown", "keydown", "wheel", "touchstart"] as const) {
    window.addEventListener(type, touch, { passive: true, capture: true, signal });
  }
  const front = () => presence.setFront(inFront());
  window.addEventListener("focus", front, { signal });
  window.addEventListener("blur", front, { signal });
  document.addEventListener("visibilitychange", front, { signal });
  // Closed, reloaded or put away: the server forgets the tab now, or after 50 s if this is lost.
  window.addEventListener("pagehide", () => presence.leave(), { signal });
  window.addEventListener(
    "pageshow",
    (event) => {
      if (event.persisted) {
        front();
        presence.start();
      }
    },
    { signal },
  );
  presence.setDevice(deviceState().device ?? null);
  const unsubscribe = onDeviceChange(() => presence.setDevice(deviceState().device ?? null));
  presence.start();
  return {
    presence,
    stop: () => {
      controller.abort();
      unsubscribe();
      presence.leave();
    },
  };
}
