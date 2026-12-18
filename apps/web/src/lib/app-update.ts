import type { AnyRouter } from "@tanstack/react-router";
import { registerSW } from "virtual:pwa-register";

/** How often an open page asks the server whether a newer version was installed. */
const CHECK_EVERY_MS = 60 * 60 * 1000;
/** Coming back into view asks again, at most this often. */
const CHECK_AGAIN_MS = 60 * 1000;
/** Away from view at least this long, a page loads the new version as it comes back. */
const LONG_AWAY_MS = 10 * 60 * 1000;

let started = false;

/**
 * Registers the service worker and keeps an open page on the version the server runs. The worker
 * serves the app from its cache, so without this a page shows the old version until it is loaded
 * twice after an update. The page asks for a new worker hourly and as it comes back into view; once
 * the new worker takes over, the page loads again at once if the person has not touched it yet, and
 * otherwise at their next move to another page or as it comes back after ten minutes away, so the
 * load does not land in the middle of what they are doing. The composer keeps its draft across it.
 */
export function startAppUpdates(router: AnyRouter): void {
  if (started || !("serviceWorker" in navigator)) return;
  started = true;
  let touched = false;
  const touch = () => {
    touched = true;
  };
  window.addEventListener("pointerdown", touch, { capture: true, once: true, passive: true });
  window.addEventListener("keydown", touch, { capture: true, once: true });

  let pending = false;
  let checkedAt = Date.now();
  let hiddenAt = document.visibilityState === "hidden" ? Date.now() : null;
  let check = () => {};

  registerSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      check = () => {
        if (registration.installing || !navigator.onLine) return;
        checkedAt = Date.now();
        // A server that does not answer right now is asked again at the next check.
        registration.update().catch(() => undefined);
      };
      setInterval(check, CHECK_EVERY_MS);
    },
    onNeedReload() {
      if (touched) pending = true;
      else window.location.reload();
    },
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now();
      return;
    }
    const away = hiddenAt === null ? 0 : Date.now() - hiddenAt;
    hiddenAt = null;
    if (pending && away >= LONG_AWAY_MS) window.location.reload();
    else if (Date.now() - checkedAt >= CHECK_AGAIN_MS) check();
  });
  router.subscribe("onBeforeNavigate", (event) => {
    if (pending && event.pathChanged) window.location.assign(event.toLocation.publicHref);
  });
}
