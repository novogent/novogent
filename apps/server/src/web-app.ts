import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { serveStatic } from "@hono/node-server/serve-static";
import { FOLDER_FILE_ROUTE } from "@novogent/api/files/raw";
import type { Context, Hono } from "hono";

// An installed server serves the built web app itself, so one address (a tunnel host, a LAN
// address, a proxy's domain) is the whole company: the app calls the origin it was opened at.

/** Paths the server answers itself; a miss under one is a 404, never the app's page. */
const SERVER_PATHS = [
  "/rpc",
  "/api",
  "/api-reference",
  "/hooks/",
  FOLDER_FILE_ROUTE,
  "/bot-images/",
  "/app-frame/",
  "/screen/",
  "/voice/",
];

/** Hashed build output never changes under its name; everything else is checked on each load. */
const cacheFor = (path: string) =>
  /[\\/]assets[\\/]/.test(path) ? "public, max-age=31536000, immutable" : "no-cache";

const ownPath = (path: string) =>
  SERVER_PATHS.some((prefix) => path === prefix.replace(/\/$/, "") || path.startsWith(prefix));

/**
 * Serves the web build in `root` after every server route: its files, and its page for any other
 * address without a file extension, so a reload on `/bots/ada` opens the app there.
 */
export function serveWebApp(app: Hono, root: string): void {
  const indexFile = join(root, "index.html");
  if (!existsSync(indexFile)) throw new Error(`The web app folder has no index.html: ${root}`);
  const page = readFileSync(indexFile, "utf8");

  app.use("/*", async (c, next) => {
    if (ownPath(c.req.path)) return next();
    return serveStatic({
      root,
      onFound: (path, found: Context) => {
        found.header("cache-control", cacheFor(path));
      },
    })(c, next);
  });

  app.get("/*", (c) => {
    if (ownPath(c.req.path) || /\.[a-z0-9]+$/i.test(c.req.path)) return c.notFound();
    c.header("cache-control", "no-cache");
    return c.html(page);
  });
}
