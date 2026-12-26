import { holdsUnsaved } from "@novogent/core/queries";
import type { AnyRouter } from "@tanstack/react-router";
import { registerSW } from "virtual:pwa-register";

/** How often an open page asks the server whether a newer version was installed. */
const CHECK_EVERY_MS = 60 * 60 * 1000;
/** Coming back into view asks again, at most this often. */
const CHECK_AGAIN_MS = 60 * 1000;
/** Away from view at least this long, a page counts as untouched when it comes back. */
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

/** The build's files a page names; a build that changed anywhere names others. */
const codeOf = (page: Document) =>
  [
    ...page.querySelectorAll('script[src^="/assets/"], link[rel="stylesheet"][href^="/assets/"]'),
  ].map((file) => file.getAttribute("src") ?? file.getAttribute("href"));

/** Whether the page the worker keeps, which the next load opens, is another version than this one. */
async function keepsNewPage(): Promise<boolean> {
  try {
    const kept = await caches.match("/index.html", { ignoreSearch: true });
    if (!kept) return false;
    const running = codeOf(document);
    const next = codeOf(new DOMParser().parseFromString(await kept.text(), "text/html"));
    return next.some((file) => !running.includes(file));
  } catch {
    // No cache storage: no worker keeps a page, and every load asks the server.
    return false;
  }
}

/** Calls `heard` when a new worker has put the server's page in place (public/update-worker.js). */
const onNewPage = (heard: () => void) =>
  navigator.serviceWorker.addEventListener("message", (event) => {
    if (event.data?.type === "novogent:new-page") heard();
  });

/**
 * Loads the page again so it runs the version the server has; false, loading nothing, when it
 * did so within the last minute, so a file that stays missing shows its error instead of a loop,
 * or when there is no network, where a load would leave the app for the browser's own error page.
 */
export function loadNewCode(): boolean {
  if (loadingNewCode) return true;
  if (!navigator.onLine) return false;
  let last = 0;
  try {
    last = Number(sessionStorage.getItem(STALE_LOAD_KEY)) || 0;
    if (Date.now() - last < STALE_LOAD_GAP_MS) return false;
    sessionStorage.setItem(STALE_LOAD_KEY, String(Date.now()));
  } catch {
    // Without session storage the page loads again once per error, as the browser allows.
  }
  loadingNewCode = true;
  void loadAgain();
  return true;
}

/** The page of a new worker is waited for this long before the page loads anyway. */
const NEW_PAGE_WAIT_MS = 3000;

/**
 * Loads the page again with the newest version the server has, as a person's pull asks: the worker
 * first asks the server for a new one, and a new one puts its page in place before the load.
 */
export async function loadAgain(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    await registration?.update();
    if (registration?.installing && !(await keepsNewPage())) {
      await new Promise<void>((resolve) => {
        onNewPage(resolve);
        setTimeout(resolve, NEW_PAGE_WAIT_MS);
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
 * twice after an update. The page asks for a new worker as it starts, hourly and as it comes back
 * into view; once a new worker has put the server's page in place, this page loads it at once if the
 * person has not touched it since it started or came back after ten minutes away, and otherwise at
 * their next move to another page, so the load does not land in the middle of what they are doing.
 * The composer keeps its draft across it, and the load waits while a page holds unsaved text. A page
 * that meets a code file the update removed, before it loads again, loads the new version at once
 * (`vite:preloadError`; the router's error page covers a load Vite does not wrap).
 */
export function startAppUpdates(router: AnyRouter): void {
  if (started) return;
  started = true;
  // The router keeps a page whose code did not load as failed for the life of the document, so once
  // the network is back the next page opened takes a load of its own.
  let missedOffline = false;
  window.addEventListener("vite:preloadError", (event) => {
    // Kept from the router offline too: it answers a missing file with a load of its own.
    if (!navigator.onLine) missedOffline = true;
    if (loadNewCode() || missedOffline) event.preventDefault();
  });
  router.subscribe("onBeforeNavigate", (event) => {
    if (missedOffline && navigator.onLine && event.pathChanged)
      window.location.assign(event.toLocation.publicHref);
  });
  if (!("serviceWorker" in navigator)) return;
  let touched = false;
  const touch = () => {
    touched = true;
  };
  window.addEventListener("pointerdown", touch, { capture: true, passive: true });
  window.addEventListener("keydown", touch, { capture: true });

  let pending = false;
  let checkedAt = Date.now();
  let hiddenAt = document.visibilityState === "hidden" ? Date.now() : null;
  let check = () => {};
  const loadNewPage = async () => {
    pending = await keepsNewPage();
    if (pending && !touched && !holdsUnsaved()) loadNewCode();
  };

  onNewPage(() => void loadNewPage());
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
    onNeedReload: () => void loadNewPage(),
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now();
      return;
    }
    if (hiddenAt !== null && Date.now() - hiddenAt >= LONG_AWAY_MS) touched = false;
    hiddenAt = null;
    if (pending && !touched && !holdsUnsaved()) loadNewCode();
    else if (Date.now() - checkedAt >= CHECK_AGAIN_MS) check();
  });
  router.subscribe("onBeforeNavigate", (event) => {
    // Text a person left unsaved lives in this page; the load waits until it is saved or dropped.
    if (pending && event.pathChanged && !holdsUnsaved())
      window.location.assign(event.toLocation.publicHref);
  });
}
