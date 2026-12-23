/**
 * Where the shell's pages may go. The main window shows only the company's Novogent (the
 * configured origin) and the shell's own address page; every other link opens in the system
 * browser. These are pure decisions; `index.ts` applies them to Electron's events.
 */
import type { Opener } from "./new-windows.ts";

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

/**
 * What the server answers itself on the company's origin (`SERVER_PATHS` in the server's
 * web-app.ts): files, frames and calls, never a page of the web app. As the window's own page one
 * would be an untrusted document standing where the company's Novogent does.
 */
const SERVER_PATHS = [
  "/rpc",
  "/api",
  "/hooks/",
  "/files/raw",
  "/bot-images/",
  "/app-frame/",
  "/screen/",
  "/voice/",
];

/** A path as servers and routers may read it: escapes decoded, and case ignored. */
export function plainPath(pathname: string): string {
  try {
    return decodeURIComponent(pathname).toLowerCase();
  } catch {
    return pathname.toLowerCase();
  }
}

/** Whether the server answers `pathname` itself, so no page of the web app is there. */
export function isServerPath(pathname: string): boolean {
  const path = plainPath(pathname);
  return SERVER_PATHS.some((prefix) => path.startsWith(prefix));
}

export type NavigationVerdict = "allow" | "external" | "block";

/** A top-level navigation in the main window. */
export function mainNavigation(url: string, origins: Origins): NavigationVerdict {
  const origin = pageOrigin(url);
  if (origin !== null && origin === origins.setup) return "allow";
  if (origin !== null && origin === origins.server)
    return isServerPath(new URL(url).pathname) ? "block" : "allow";
  return isExternal(url) ? "external" : "block";
}

/**
 * Whether the page now in the main window is one the shell put there. `frameOrigin` is what
 * Chromium says of the document: a sandboxed one is `"null"` even at the company's own address.
 */
export function isShellPage(frameOrigin: string, origins: Origins): boolean {
  return (
    frameOrigin === origins.setup || (origins.server !== null && frameOrigin === origins.server)
  );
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

/**
 * `opener` is who announced the window for a press in its own document (`new-windows.ts`), null
 * when nobody did. The page draws frames of content nobody vouches for, so a frame never gets a
 * window of the shell.
 */
export function windowOpen(
  url: string,
  opener: Opener | null,
  origins: Origins,
): WindowOpenVerdict {
  if (opener === null) return "block";
  if (url === "" || url === "about:blank") return opener === "page" ? "sign-in" : "block";
  const origin = pageOrigin(url);
  if (origin !== null && origin === origins.server) return "in-app";
  return isExternal(url) ? "external" : "block";
}

/** A sign-in window follows the sign-in's own web pages, and nothing else. */
export function signInNavigation(url: string): boolean {
  const protocol = protocolOf(url);
  return protocol === "https:" || protocol === "http:";
}

/** Permissions the company's own page gets without a question. */
const PAGE_GRANTED: ReadonlySet<string> = new Set([
  "notifications",
  "clipboard-sanitized-write",
  "fullscreen",
]);
/** What a frame drawn in that page may have too: Chromium asks for the person's press for both. */
const FRAME_GRANTED: ReadonlySet<string> = new Set(["clipboard-sanitized-write", "fullscreen"]);

/**
 * `ask` is the microphone and the camera, which the person allows per company. `pageOrigin` is the
 * real origin of the window's page, `isMainFrame` whether that page asks rather than a frame in it.
 * Every other page and every other permission is refused, reading the clipboard among them.
 */
export function permissionVerdict(
  permission: string,
  isMainFrame: boolean,
  pageOrigin: string | null,
  server: string | null,
): "allow" | "ask" | "refuse" {
  if (server === null || pageOrigin !== server) return "refuse";
  if (!isMainFrame) return FRAME_GRANTED.has(permission) ? "allow" : "refuse";
  if (permission === "media") return "ask";
  return PAGE_GRANTED.has(permission) ? "allow" : "refuse";
}
