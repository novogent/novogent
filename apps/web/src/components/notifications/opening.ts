import { COMPANY_BOT_ID } from "@novogent/api/schemas/bot-id";
import { GROUP_ID_PATTERN, groupView } from "@novogent/api/schemas/group-id";
import { TOPIC_ID_PATTERN, topicView } from "@novogent/api/schemas/topic-id";

/**
 * The page a clicked notification asked for, as the service worker keeps it (public/push-worker.js,
 * `keepOpening`, under the same cache and key). The worker also tells an open window at once; a
 * home-screen app on iOS may lose that message while it wakes, or open at its start page whatever
 * the worker asked, so the app reads the kept request whenever it comes to the front. Each tap
 * opens its page once, by whichever way reaches the app first.
 */

const CACHE = "novogent-opening-v2";
const KEY = "/novogent-opening";
/** A request older than this is from an earlier tap, not the one that brought the app forward. */
const FRESH_MS = 2 * 60_000;

/** A topic and a Bot's other pages do not show what is waiting in Bot Chat. */
export function chatOnScreen(pathname: string, search: string): string | null {
  const bot = /^\/bots\/([^/]+)\/?$/.exec(pathname)?.[1];
  if (!bot || !COMPANY_BOT_ID.test(bot) || new URLSearchParams(search).has("topic")) return null;
  return bot;
}

/** The conversation in front of the person, as the server names it: the Bot Chat, a topic or a group. */
export function conversationOnScreen(pathname: string, search: string): string | null {
  const group = /^\/groups\/([^/]+)\/?$/.exec(pathname)?.[1];
  if (group && group !== "new" && GROUP_ID_PATTERN.test(group)) return groupView(group);
  const bot = /^\/bots\/([^/]+)\/?$/.exec(pathname)?.[1];
  const topic = new URLSearchParams(search).get("topic");
  if (!topic) return chatOnScreen(pathname, search);
  return bot && COMPANY_BOT_ID.test(bot) && TOPIC_ID_PATTERN.test(topic)
    ? topicView(bot, topic)
    : null;
}

/** Accept only destinations the notifier can produce. Never let a malformed topic fall back to Bot Chat. */
function pageOf(href: unknown): string | null {
  if (typeof href !== "string" || href.length > 512 || /[\s\\]/.test(href)) return null;
  if (
    href === "/company" ||
    href === "/company/budget" ||
    href === "/company/decisions" ||
    href === "/company/rules" ||
    href === "/settings/notifications" ||
    GROUP_ID_PATTERN.test(/^\/groups\/([^/?#]+)$/.exec(href)?.[1] ?? "") ||
    /^\/company\/decisions\/[\w-]{1,64}$/.test(href)
  )
    return href;
  const match = /^\/bots\/([^/?#]+)(?:\/routines\/([\w.-]{1,80})|\?([^#]+))?$/.exec(href);
  if (!match?.[1] || !COMPANY_BOT_ID.test(match[1])) return null;
  if (match[2] === "." || match[2] === "..") return null;
  if (!match[3]) return href;
  const params = new URLSearchParams(match[3]);
  const [row, topic] = [params.get("row"), params.get("topic")];
  const count = [...params].length;
  if (count !== Number(row !== null) + Number(topic !== null) || !count) return null;
  if (row !== null && !/^\d{1,15}$/.test(row)) return null;
  if (topic !== null && !TOPIC_ID_PATTERN.test(topic)) return null;
  return href;
}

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
    if (typeof request !== "object" || request === null) return null;
    const id = Reflect.get(request, "id");
    const device = Reflect.get(request, "device");
    const at = Reflect.get(request, "at");
    const href = pageOf(Reflect.get(request, "href"));
    if (!href || typeof id !== "string" || !id || typeof device !== "string" || !device)
      return null;
    if (
      typeof at !== "number" ||
      !Number.isSafeInteger(at) ||
      at > Date.now() ||
      Date.now() - at > FRESH_MS
    )
      return null;
    return (await current(device)) ? href : null;
  } catch {
    return null;
  }
}
