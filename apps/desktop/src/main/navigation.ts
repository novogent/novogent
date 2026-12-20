/**
 * Where the shell's pages may go. The main window shows only the company's Novogent (the
 * configured origin) and the shell's own address page; every other link opens in the system
 * browser. These are pure decisions; `guard.ts` applies them to Electron's events.
 */
export interface Origins {
  /** The configured Novogent origin, or null before the first address is chosen. */
  server: string | null;
  /** The origin of the shell's local address page. */
  setup: string;
}

const EXTERNAL_PROTOCOLS: ReadonlySet<string> = new Set(["http:", "https:", "mailto:"]);
/** Documents a frame inside the page draws itself; never another website. */
const FRAME_DOCUMENTS: ReadonlySet<string> = new Set(["about:", "data:", "blob:"]);

/** The scheme of the shell's local address page, registered with Chromium as a standard scheme. */
export const SETUP_SCHEME = "novogent-shell";
export const SETUP_ORIGIN = `${SETUP_SCHEME}://setup`;
export const SETUP_URL = `${SETUP_ORIGIN}/index.html`;

export function originOf(url: string): string | null {
  if (!URL.canParse(url)) return null;
  const parsed = new URL(url);
  if (parsed.origin !== "null") return parsed.origin;
  // Node's URL calls a custom scheme's origin opaque; Chromium gives the registered one a real origin.
  return parsed.protocol === `${SETUP_SCHEME}:` && parsed.host
    ? `${parsed.protocol}//${parsed.host}`
    : null;
}

function protocolOf(url: string): string | null {
  return URL.canParse(url) ? new URL(url).protocol : null;
}

/** Whether `url` may open in the system browser: web pages and mail only, never files or apps. */
export function isExternal(url: string): boolean {
  const protocol = protocolOf(url);
  return protocol !== null && EXTERNAL_PROTOCOLS.has(protocol);
}

/**
 * The origin of a page the main window may show: a web page or the address page. A `blob:` or
 * `data:` document carries its maker's origin, but shown in the window it would replace the app
 * with nothing to come back by.
 */
function pageOrigin(url: string): string | null {
  const protocol = protocolOf(url);
  return protocol === "http:" || protocol === "https:" || protocol === `${SETUP_SCHEME}:`
    ? originOf(url)
    : null;
}

export type NavigationVerdict = "allow" | "external" | "block";

/** A top-level navigation in the main window. */
export function mainNavigation(url: string, origins: Origins): NavigationVerdict {
  const origin = pageOrigin(url);
  if (origin !== null && (origin === origins.server || origin === origins.setup)) return "allow";
  return isExternal(url) ? "external" : "block";
}

/** A navigation inside a frame of the page. */
export function frameNavigation(url: string, origins: Origins): boolean {
  const origin = originOf(url);
  if (origin !== null && origin === origins.server) return true;
  const protocol = protocolOf(url);
  return protocol !== null && FRAME_DOCUMENTS.has(protocol);
}

/**
 * What a page's `window.open` or `target="_blank"` link becomes. An empty window opened by the
 * company's Novogent is the tab a connection's sign-in moves into (the web opens it first, inside the
 * click, and then sends it to the sign-in), so it opens as a sign-in window of the shell.
 */
export type WindowOpenVerdict = "sign-in" | "in-app" | "external" | "block";

export function windowOpen(
  url: string,
  openerOrigin: string | null,
  origins: Origins,
): WindowOpenVerdict {
  const fromServer = origins.server !== null && openerOrigin === origins.server;
  if (url === "" || url === "about:blank") return fromServer ? "sign-in" : "block";
  const origin = pageOrigin(url);
  if (fromServer && origin === origins.server) return "in-app";
  return isExternal(url) ? "external" : "block";
}

/** A sign-in window follows the sign-in's own web pages, and nothing else. */
export function signInNavigation(url: string): boolean {
  const protocol = protocolOf(url);
  return protocol === "https:" || protocol === "http:";
}

/**
 * Permissions the company's Novogent gets: notifications, the microphone (audio only, for voice),
 * the clipboard and full screen. Every other page and every other permission is refused.
 */
const GRANTED: ReadonlySet<string> = new Set([
  "notifications",
  "media",
  "clipboard-read",
  "clipboard-sanitized-write",
  "fullscreen",
]);

export function permissionAllowed(
  permission: string,
  requestingOrigin: string | null,
  server: string | null,
  mediaTypes: readonly string[] = [],
): boolean {
  if (server === null || requestingOrigin !== server || !GRANTED.has(permission)) return false;
  return permission !== "media" || mediaTypes.every((type) => type === "audio");
}
