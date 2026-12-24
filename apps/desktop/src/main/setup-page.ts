import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { Session } from "electron";

import { SETUP_SCHEME } from "./navigation.ts";

/*
 * The shell's local pages, the address page and the window about Bots on this computer, are served
 * from the app's own files on a scheme of their own: a real origin for the navigation rules and a
 * strict content security policy, with no file:// access for the page. A scheme handler belongs to
 * one session, so each session the shell's pages use serves its page itself (once).
 */

const filesOf = (host: string): Readonly<Record<string, string>> => ({
  "/index.html": "text/html; charset=utf-8",
  [`/${host}.js`]: "text/javascript; charset=utf-8",
  [`/${host}.css`]: "text/css; charset=utf-8",
});

const policyOf = (images: string) =>
  `default-src 'none'; script-src 'self'; style-src 'self'; img-src ${images}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;

/** The privileges `protocol.registerSchemesAsPrivileged` takes for the scheme, before ready. */
export const SETUP_PRIVILEGES = { standard: true, secure: true } as const;

/** Serves the address page's files from `directory` in `on`; anything else is not found. */
export const serveSetupPage = (directory: string, on: Session): void =>
  servePage(directory, "setup", on);

/**
 * Serves one local page in `on`: its HTML, and the script and the styles named after its host.
 * `dataImages` lets it show pictures the main process hands it.
 */
export function servePage(
  directory: string,
  host: string,
  on: Session,
  { dataImages = false } = {},
): void {
  const files = filesOf(host);
  const policy = policyOf(dataImages ? "'self' data:" : "'self'");
  on.protocol.handle(SETUP_SCHEME, async (request) => {
    const url = new URL(request.url);
    const type = url.host === host ? files[url.pathname] : undefined;
    const body = type
      ? await readFile(join(directory, url.pathname.slice(1))).catch(() => null)
      : null;
    if (!type || !body) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(body), {
      headers: { "content-type": type, "content-security-policy": policy },
    });
  });
}
