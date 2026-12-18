import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { Session } from "electron";

import { SETUP_SCHEME } from "./navigation.ts";

/*
 * The shell's one local page, the address page, is served from the app's own files on a scheme
 * of its own: a real origin for the navigation rules and a strict content security policy, with
 * no file:// access for the page. A scheme handler belongs to one session, so each session the
 * shell's pages use serves the page itself (once).
 */

const FILES: Readonly<Record<string, string>> = {
  "/index.html": "text/html; charset=utf-8",
  "/setup.js": "text/javascript; charset=utf-8",
  "/setup.css": "text/css; charset=utf-8",
};

const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** The privileges `protocol.registerSchemesAsPrivileged` takes for the scheme, before ready. */
export const SETUP_PRIVILEGES = { standard: true, secure: true } as const;

/** Serves the address page's files from `directory` in `on`; anything else is not found. */
export function serveSetupPage(directory: string, on: Session): void {
  on.protocol.handle(SETUP_SCHEME, async (request) => {
    const url = new URL(request.url);
    const type = url.host === "setup" ? FILES[url.pathname] : undefined;
    const body = type
      ? await readFile(join(directory, url.pathname.slice(1))).catch(() => null)
      : null;
    if (!type || !body) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(body), {
      headers: { "content-type": type, "content-security-policy": POLICY },
    });
  });
}
