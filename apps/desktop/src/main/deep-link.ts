/**
 * The scheme the operating system hands to Novogent: `novogent://bots/ada` (with `?text=` the chat
 * opens with that text in the composer), `novogent://connect?server=…`.
 */
export const SCHEME = "novogent";

export type DeepLink =
  /** A page of the company's Novogent, as a path of the web app. */
  | { kind: "open"; path: string }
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
  if (url.origin !== PROBE_ORIGIN) return null;
  return `${url.pathname}${url.search}`;
}

export function parseDeepLink(raw: string): DeepLink | null {
  if (raw.length > MAX_LINK || !URL.canParse(raw)) return null;
  const url = new URL(raw);
  if (url.protocol !== `${SCHEME}:`) return null;
  if (url.host === "connect") {
    const address = url.searchParams.get("server")?.trim();
    return address ? { kind: "connect", address } : null;
  }
  // `novogent://bots/ada` parses with host "bots"; `novogent:///bots/ada` with an empty host.
  const path = appPath(`/${url.host}${url.pathname}`.replace(/^\/\//, "/") + url.search);
  return path ? { kind: "open", path } : null;
}

/** The first `novogent://` link among command-line arguments (Windows and Linux hand links over so). */
export function linkInArguments(argv: readonly string[]): string | null {
  return argv.find((arg) => arg.startsWith(`${SCHEME}://`)) ?? null;
}

/** The path of a Bot's chat in the web app. */
export function botChatPath(botId: string): string {
  return `/bots/${encodeURIComponent(botId)}`;
}
