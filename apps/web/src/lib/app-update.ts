import type { AnyRouter } from "@tanstack/react-router";
import { registerSW } from "virtual:pwa-register";

/** How often an open page asks the server whether a newer version was installed. */
const CHECK_EVERY_MS = 60 * 60 * 1000;
/** Coming back into view asks again, at most this often. */
const CHECK_AGAIN_MS = 60 * 1000;
/** Away from view at least this long, a page loads the new version as it comes back. */
const LONG_AWAY_MS = 10 * 60 * 1000;

/** A load for new code waits this long before another, so a file still missing shows its error. */
const STALE_LOAD_GAP_MS = 60 * 1000;
const STALE_LOAD_KEY = "novogent-stale-load";

let started = false;
let loadingNewCode = false;

/**
 * Whether `error` is a page's code file failing to load (each browser says it in its own words);
 * after an update a page still running the old version asks for files the server no longer has.
 */
export function isStaleCode(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /dynamically imported module|importing a module script failed|unable to preload css/i.test(
    message,
  );
}

/**
 * Loads the page again so it runs the version the server has; false, loading nothing, when it
 * did so within the last minute, so a file that stays missing shows its error instead of a loop.
 */
export function loadNewCode(): boolean {
  if (loadingNewCode) return true;
  let last = 0;
  try {
    last = Number(sessionStorage.getItem(STALE_LOAD_KEY)) || 0;
    if (Date.now() - last < STALE_LOAD_GAP_MS) return false;
    sessionStorage.setItem(STALE_LOAD_KEY, String(Date.now()));
  } catch {
    // Without session storage the page loads again once per error, as the browser allows.
  }
  loadingNewCode = true;
  window.location.reload();
  return true;
}

/** A newer worker that is installing is waited for this long before the page loads anyway. */
const NEW_WORKER_WAIT_MS = 3000;

/**
 * Loads the page again with the newest version the server has, as a person's pull asks: the worker
 * first asks the server for a new one, and a new one that is installing takes over before the load.
 */
export async function loadAgain(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    await registration?.update();
    if (registration?.installing || registration?.waiting) {
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), {
          once: true,
        });
        setTimeout(resolve, NEW_WORKER_WAIT_MS);
      });
    }
  } catch {
    // A server out of reach right now: the page loads what the worker holds.
  }
  window.location.reload();
}

/**
 * Registers the service worker and keeps an open page on the version the server runs. The worker
 * serves the app from its cache, so without this a page shows the old version until it is loaded
 * twice after an update. The page asks for a new worker hourly and as it comes back into view; once
 * the new worker takes over, the page loads again at once if the person has not touched it yet, and
 * otherwise at their next move to another page or as it comes back after ten minutes away, so the
 * load does not land in the middle of what they are doing. The composer keeps its draft across it.
 * A page that meets a code file the update removed, before it loads again, loads the new version
 * at once (`vite:preloadError`; the router's error page covers a load Vite does not wrap).
 */
export function startAppUpdates(router: AnyRouter): void {
  if (started) return;
  started = true;
  window.addEventListener("vite:preloadError", (event) => {
    if (loadNewCode()) event.preventDefault();
  });
  if (!("serviceWorker" in navigator)) return;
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
