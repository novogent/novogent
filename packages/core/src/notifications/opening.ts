import { COMPANY_BOT_ID } from "@novogent/api/schemas/bot-id";
import { GROUP_ID_PATTERN, groupView } from "@novogent/api/schemas/group-id";
import { TOPIC_ID_PATTERN, topicView } from "@novogent/api/schemas/topic-id";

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
export function notePageOf(href: unknown): string | null {
  if (typeof href !== "string" || href.length > 512 || /[\s\\]/.test(href)) return null;
  if (
    href === "/waiting" ||
    href === "/board" ||
    href === "/company" ||
    href === "/company/budget" ||
    href === "/company/decisions" ||
    href === "/company/rules" ||
    href === "/settings/notifications" ||
    // A message somebody was named in is told by its id.
    GROUP_ID_PATTERN.test(
      /^\/groups\/([^/?#]+)(?:\?at=user%3A[0-9a-f]{64})?$/.exec(href)?.[1] ?? "",
    ) ||
    /^\/company\/decisions\/[\w-]{1,64}$/.test(href)
  )
    return href;
  const lost = /^\/bots\/([^/?#]+)\/connections\?connection=[^&=#]+$/.exec(href)?.[1];
  if (lost) return COMPANY_BOT_ID.test(lost) ? href : null;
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

/** The page a pressed note asks for, and the sign-up of this device the note was sent to. */
export interface NoteOpening {
  href: string;
  /** Null for a note the app showed itself, which was sent to no device. */
  device: string | null;
}

/** Reads a kept press; null when it is malformed, names no page of the app, or is not of now. */
export function noteOpeningOf(request: unknown): NoteOpening | null {
  if (typeof request !== "object" || request === null) return null;
  const id = Reflect.get(request, "id");
  const device = Reflect.get(request, "device") ?? null;
  const at = Reflect.get(request, "at");
  const href = notePageOf(Reflect.get(request, "href"));
  if (!href || typeof id !== "string" || !id) return null;
  if (device !== null && (typeof device !== "string" || !device)) return null;
  if (
    typeof at !== "number" ||
    !Number.isSafeInteger(at) ||
    at > Date.now() ||
    Date.now() - at > FRESH_MS
  )
    return null;
  return { href, device };
}
