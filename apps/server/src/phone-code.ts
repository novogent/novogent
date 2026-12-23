import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { serveStatic } from "@hono/node-server/serve-static";
import type { Hono } from "hono";

// A release carries the phone app's code, and its server hands it to installed apps in the Expo
// Updates protocol (ADR-033). The publisher signed it, so the server can withhold it and not change
// it. Nobody signs in for it, as for the web app's files.

const CODE_ROUTE = "/phone/code";
const ASSETS = "/phone/assets/";
const PROTOCOL = { "expo-protocol-version": "1", "expo-sfv-version": "0" };

/** Serves the folder `apps/native/scripts/phone-code.mts` writes; without one, there is no newer code. */
export function servePhoneCode(app: Hono, root: string | undefined): void {
  app.get(CODE_ROUTE, (c) => {
    const system = c.req.header("expo-platform") ?? "";
    const native = c.req.header("expo-runtime-version") ?? "";
    if (!/^(?:ios|android)$/.test(system) || !/^\d{1,9}$/.test(native))
      return c.text("Not a phone app's request", 400);
    const headers = { ...PROTOCOL, "cache-control": "private, max-age=0" };
    const file = join(root ?? "", native, system);
    if (!root || !existsSync(`${file}.json`)) return c.body(null, 204, headers);
    return c.body(readFileSync(`${file}.json`, "utf8"), 200, {
      ...headers,
      "content-type": "application/expo+json",
      "expo-signature": readFileSync(`${file}.sig`, "utf8"),
    });
  });

  if (!root) return;
  const files = serveStatic({ root, rewriteRequestPath: (path) => path.replace("/phone/", "/") });
  app.get(`${ASSETS}:name{[0-9a-f]{64}}`, async (c) => {
    const found = await files(c, async () => undefined);
    if (!found) return c.notFound();
    // The app keeps the files itself. A cache would hand it a damaged download again for ever.
    found.headers.set("cache-control", "no-store");
    found.headers.set("content-type", "application/octet-stream");
    // The files lie gzipped in the release: every phone reads that, and the code is large.
    found.headers.set("content-encoding", "gzip");
    return found;
  });
}
