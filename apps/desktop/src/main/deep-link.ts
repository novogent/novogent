import { COMPANY_BOT_ID } from "@novogent/api/schemas/bot-id";
import { botIdSchema } from "@novogent/api/schemas/bots";
import { memberKeySchema } from "@novogent/api/schemas/company";
import { topicIdSchema } from "@novogent/api/schemas/topics";

import { isServerPath, plainPath } from "./navigation.ts";
import { isAllowedOrigin } from "@novogent/core/server-address";
import type { Company } from "./state.ts";

/**
 * The scheme the operating system hands to Novogent: `novogent://bots/<id>` (with `?text=` the chat
 * opens with that text in the composer), `novogent://connect?server=…`.
 */
export const SCHEME = "novogent";

export type DeepLink =
  /** A page of the company's Novogent, as a path of the web app. */
  | { kind: "open"; path: string; server?: string }
  /** An address to fill into the address page; the person still presses Connect. */
  | { kind: "connect"; address: string };

const MAX_LINK = 2048;
const PROBE_ORIGIN = "https://novogent.invalid";

/**
 * A path inside the web app, or null: it must stay on the app's own origin once resolved, so
 * `//other.site` or a scheme cannot leave it. Dot segments are resolved away.
 */
export function appPath(path: string): string | null {
  if (!path.startsWith("/") || path.startsWith("//") || /[\\\p{Cc}]/u.test(path)) return null;
  if (!URL.canParse(path, PROBE_ORIGIN)) return null;
  const url = new URL(path, PROBE_ORIGIN);
  // Resolving dot segments can leave two leading slashes when the shell reopens the path.
  if (url.origin !== PROBE_ORIGIN || url.pathname.startsWith("//")) return null;
  let page: string;
  try {
    page = decodeURIComponent(url.pathname).replace(/\/$/, "");
  } catch {
    return null;
  }
  const bot = /^\/bots\/([^/]*)/i.exec(page);
  if (bot && !/^\/bots\/(new|from-link)$/i.test(page)) {
    if (!COMPANY_BOT_ID.test(bot[1] ?? "")) return null;
    if (url.searchParams.getAll("with").some((id) => !COMPANY_BOT_ID.test(id))) return null;
    const topics = url.searchParams.getAll("topic");
    if (topics.length > 1 || (topics.length && !topicIdSchema.safeParse(topics[0]).success))
      return null;
  }
  if (
    /^\/(board|routines)$/i.test(page) &&
    url.searchParams.getAll("bot").some((id) => !COMPANY_BOT_ID.test(id))
  )
    return null;
  const team = /^\/company\/memory\/team\/(.*)$/i.exec(page);
  if (team && !memberKeySchema.safeParse(team[1]).success) return null;
  return `${url.pathname}${url.search}`;
}

/**
 * A path a link from outside the page may open, or null. It never leads to the page that approves
 * a desktop sign-in or ends a connection's, nor to the login page's way on to another page, nor to
 * what the server answers itself.
 */
export function linkPath(path: string): string | null {
  const known = appPath(path);
  if (known === null) return null;
  const { pathname, searchParams } = new URL(known, PROBE_ORIGIN);
  if (isServerPath(pathname)) return null;
  const page = plainPath(pathname).split("/").find(Boolean);
  if (page === "device" || page === "connection-return") return null;
  return page === "login" && searchParams.has("redirect") ? null : known;
}

export function parseDeepLink(raw: string): DeepLink | null {
  if (raw.length > MAX_LINK || !URL.canParse(raw)) return null;
  const url = new URL(raw);
  if (url.protocol !== `${SCHEME}:` || url.username || url.password || url.port) return null;
  const servers = url.searchParams.getAll("server");
  if (servers.length > 1) return null;
  if (url.host === "connect") {
    const address = servers[0]?.trim();
    return address ? { kind: "connect", address } : null;
  }
  const server = servers[0];
  if (server !== undefined) {
    if (!isAllowedOrigin(server)) return null;
    url.searchParams.delete("server");
  }
  // `novogent://bots/<id>` has host "bots". `novogent:///bots/<id>` has an empty host.
  const path = linkPath(`/${url.host}${url.pathname}`.replace(/^\/\//, "/") + url.search);
  return path ? { kind: "open", path, ...(server ? { server } : {}) } : null;
}

/** A server in a link selects an existing partition. With several companies it is required. */
export function linkCompany(companies: readonly Company[], server?: string): Company | undefined {
  if (server !== undefined) return companies.find((company) => company.server === server);
  return companies.length === 1 ? companies[0] : undefined;
}

/** The first `novogent://` link among command-line arguments (Windows and Linux hand links over so). */
export function linkInArguments(argv: readonly string[]): string | null {
  return argv.find((arg) => arg.startsWith(`${SCHEME}://`)) ?? null;
}

/** The chat a path of the web app shows, a Bot's, a topic's or a group's, as its shortest path. */
export function chatPath(path: string): string | null {
  const known = linkPath(path);
  if (known === null) return null;
  const { pathname, searchParams } = new URL(known, PROBE_ORIGIN);
  const page = pathname.replace(/\/$/, "");
  if (!/^\/(bots|groups)\/[^/]+$/.test(page) || /\/(new|from-link)$/.test(page)) return null;
  const topic = searchParams.get("topic");
  return topic && page.startsWith("/bots/") ? `${page}?topic=${encodeURIComponent(topic)}` : page;
}

/** The path of a Bot's chat in the web app. */
export function botChatPath(botId: string, topic?: string | null): string {
  const path = `/bots/${botIdSchema.parse(botId)}`;
  return topic == null ? path : `${path}?topic=${encodeURIComponent(topicIdSchema.parse(topic))}`;
}
