// The part of core that imports no React: `opening.test.mjs` runs this file in plain Node.
import { noteOpeningOf } from "@novogent/core/note-opening";

/**
 * The page a clicked notification asked for, as the service worker keeps it (public/push-worker.js,
 * `keepOpening`, under the same cache and key). The worker also tells an open window at once; a
 * home-screen app on iOS may lose that message while it wakes, or open at its start page whatever
 * the worker asked, so the app reads the kept request whenever it comes to the front. Each tap
 * opens its page once, by whichever way reaches the app first.
 */

const CACHE = "novogent-opening-v2";
const KEY = "/novogent-opening";

/** Signing out or turning notifications off discards both pending taps and delivered ids. */
export async function forgetOpenings(): Promise<void> {
  if (typeof caches !== "undefined") await caches.delete(CACHE).catch(() => false);
}

/** The message, pageshow and visibilitychange may race in several windows. Only one can delete the tap. */
export async function takeOpening(
  current: (device: string) => Promise<boolean>,
  fallback?: unknown,
): Promise<string | null> {
  try {
    let request = fallback;
    if (request === undefined) {
      if (typeof caches === "undefined") return null;
      const cache = await caches.open(CACHE);
      const kept = await cache.match(KEY);
      if (!kept || !(await cache.delete(KEY))) return null;
      request = await kept.json();
    }
    const opening = noteOpeningOf(request);
    if (!opening?.device) return null;
    return (await current(opening.device)) ? opening.href : null;
  } catch {
    return null;
  }
}
