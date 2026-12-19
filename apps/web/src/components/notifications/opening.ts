/**
 * The page a clicked notification asked for, as the service worker keeps it (public/push-worker.js,
 * `keepOpening`, under the same cache and key). The worker also tells an open window at once; a
 * home-screen app on iOS may lose that message while it wakes, or open at its start page whatever
 * the worker asked, so the app reads the kept request whenever it comes to the front. Each tap
 * opens its page once, by whichever way reaches the app first.
 */

const CACHE = "novogent-opening";
const KEY = "/novogent-opening";
/** A request older than this is from an earlier tap, not the one that brought the app forward. */
const FRESH_MS = 2 * 60_000;

const handled = new Set<string>();

/** Only the app's own pages open from a notification. */
const pageOf = (href: unknown): string | null =>
  typeof href === "string" && href.startsWith("/") && !href.startsWith("//") ? href : null;

/** Whether the tap `id` still has its page to open; true once, the first time it is asked. */
export function firstOpening(id: string | undefined): boolean {
  if (id === undefined) return true;
  if (handled.has(id)) return false;
  handled.add(id);
  return true;
}

/** The page the last tap asked for and no window has opened yet, taken once; null when none waits. */
export async function takeOpening(): Promise<string | null> {
  if (typeof caches === "undefined") return null;
  try {
    const cache = await caches.open(CACHE);
    const kept = await cache.match(KEY);
    if (!kept) return null;
    await cache.delete(KEY);
    const request: unknown = await kept.json();
    if (typeof request !== "object" || request === null) return null;
    const id = Reflect.get(request, "id");
    const at = Reflect.get(request, "at");
    const href = pageOf(Reflect.get(request, "href"));
    if (typeof id !== "string" || typeof at !== "number" || !href) return null;
    if (Date.now() - at > FRESH_MS || !firstOpening(id)) return null;
    return href;
  } catch {
    return null;
  }
}
