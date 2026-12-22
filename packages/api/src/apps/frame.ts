import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import type { Database } from "@novogent/db";
import { session } from "@novogent/db/schema/auth";
import { eq } from "drizzle-orm";

import { opens, readAudience } from "./audience";
import { appDesk } from "./desk";
import { PAGE_BASE, PAGE_STYLES } from "./page";

// The address an app's page loads from (ADR-028): a version and a grant the server signed for one
// sign-in, so the frame needs no cookie and a copied address ends with that sign-in, and a content
// policy that sandboxes the page wherever it opens. The page never gets this server's origin, so it
// cannot read a session or an answer of the API. A browser still sends cookies with a request an
// opaque origin makes, so two things keep the page from acting as the person: its policy names its
// own files and not the server, and the server refuses a request of an origin that is not its own.

/** Where the server serves an app's built files. */
export const APP_FRAME_ROUTE = "/app-frame/*";
const PREFIX = "/app-frame/";

/** How long a grant holds at least, and the step its end is rounded up to, so a day's loads share a cache. */
const GRANT_STEP_S = 12 * 60 * 60;

/** The key grants are signed with: from the server's secret, or fresh for a server without one. */
export function frameKeyOf(secret: string | undefined): Buffer {
  return secret
    ? createHmac("sha256", secret).update("novogent app frames").digest()
    : randomBytes(32);
}

const temporaryKeys = new WeakMap<Database, Buffer>();

/** Embedded callers without an installation secret still sign for exactly one workspace. */
export function workspaceFrameKey({ db, frameKey }: { db: Database; frameKey?: Buffer }): Buffer {
  if (frameKey) return frameKey;
  const found = temporaryKeys.get(db);
  if (found) return found;
  const fresh = frameKeyOf(undefined);
  temporaryKeys.set(db, fresh);
  return fresh;
}

const macOf = (key: Buffer, scope: string, end: number) =>
  createHmac("sha256", key).update(`${scope}.${end}`).digest("base64url").slice(0, 32);

function grantFor(key: Buffer, scope: string, now: number): string {
  const end = (Math.floor(now / 1000 / GRANT_STEP_S) + 2) * GRANT_STEP_S;
  return `${end}.${macOf(key, scope, end)}`;
}

const assetScope = (version: string, session: string) =>
  JSON.stringify(["asset", version, session]);

/**
 * The frame's address for `version`, relative to the server, held until at least 12 hours on while
 * the sign-in it was given to (`session`, by its id) lasts.
 */
export function appFrameUrl(
  key: Buffer,
  version: string,
  session: string,
  now = Date.now(),
): string {
  return folderOf(version, grantFor(key, assetScope(version, session), now), session);
}

/** The path a version's files are served under for one sign-in. */
const folderOf = (version: string, grant: string, session: string) =>
  `${PREFIX}${encodeURIComponent(version)}/${grant}.${encodeURIComponent(session)}/`;

/** The person whose sign-in `id` is, while it lasts. */
async function signedIn(db: Database, id: string, now: number): Promise<string | null> {
  const [row] = await db
    .select({ userId: session.userId, expiresAt: session.expiresAt })
    .from(session)
    .where(eq(session.id, id));
  return row && row.expiresAt.getTime() > now ? row.userId : null;
}

function grantHolds(key: Buffer, scope: string, grant: string, now: number): boolean {
  if (!/^[1-9]\d{0,14}\.[a-zA-Z0-9_-]{32}$/.test(grant)) return false;
  const [end = "", mac = ""] = grant.split(".");
  const until = Number(end);
  if (!Number.isSafeInteger(until) || until * 1000 <= now) return false;
  const expected = Buffer.from(macOf(key, scope, until));
  const given = Buffer.from(mac);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

type Version = { name: string; id: string; bot: string };
type Viewer = { user: { id: string }; session: { id: string } };

const bridgeScope = (row: Version, viewer: Viewer) =>
  JSON.stringify(["bridge", row.name, row.id, row.bot, viewer.user.id, viewer.session.id]);

/** Only the signed-in host receives the bridge grant. A static file URL cannot authorize calls. */
export function bridgeGrant(key: Buffer, row: Version, viewer: Viewer, now = Date.now()): string {
  return grantFor(key, bridgeScope(row, viewer), now);
}

export function bridgeGrantHolds(
  key: Buffer,
  row: Version,
  viewer: Viewer,
  grant: string,
  now = Date.now(),
): boolean {
  return grantHolds(key, bridgeScope(row, viewer), grant, now);
}

const SANDBOX =
  "sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals";

/**
 * The page's content policy: sandboxed even when its address is opened on its own, its own version's
 * files and the origins its manifest names, and drawn only inside Novogent's own pages. Its files are
 * named by `folder`, the address it was granted, on the `host` it was asked at and on each of this
 * installation's origins, where a proxy in front of the server hides that host. `'self'` would be
 * the whole server, its API included, so the installation's own origins are no `network` either.
 */
export function framePolicy(
  { host, folder }: { host: string; folder: string },
  network: readonly string[],
  ancestors: readonly string[],
): string {
  const ours = new Set([host, ...ancestors.map((origin) => URL.parse(origin)?.host)]);
  const outside = network.filter((origin) => !ours.has(URL.parse(origin)?.host)).join(" ");
  // A policy has no way to write an IPv6 address, so a page asked for at one keeps `'self'`.
  const files = host.startsWith("[")
    ? "'self'"
    : [host, ...ancestors.filter((origin) => /^https?:\/\/[^[]/.test(origin))]
        .map((origin) => origin + folder)
        .join(" ");
  return [
    SANDBOX,
    // One list for what the page loads, connects to and runs: its scripts are its own to write, so a
    // list for each kind would keep nothing more out and repeat the addresses past a proxy's limit.
    `default-src ${files} ${outside} 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' data: blob:`,
    "object-src 'none'",
    `frame-src ${outside || "'none'"}`,
    `form-action ${outside || "'none'"}`,
    `base-uri ${files}`,
    `frame-ancestors ${ancestors.join(" ") || "'none'"}`,
  ].join("; ");
}

/** `page` with `head` first in its head, so the bridge runs before the app's own scripts. */
export function withHead(page: string, head: string): string {
  const after = (pattern: RegExp) => {
    const match = pattern.exec(page);
    return match ? match.index + match[0].length : -1;
  };
  // Up to the next `<` only: one unclosed tag after another must not each be read to the page's end.
  const inHead = after(/<head(?:\s[^<>]*)?>/i);
  if (inHead >= 0) return page.slice(0, inHead) + head + page.slice(inHead);
  const inHtml = after(/<html(?:\s[^<>]*)?>/i);
  if (inHtml >= 0) return `${page.slice(0, inHtml)}<head>${head}</head>${page.slice(inHtml)}`;
  return `<!doctype html><html><head>${head}</head><body>${page}</body></html>`;
}

/** Whether an address answers depends on where it opens, so no cache gives the frame's copy to a tab. */
const VARY = { vary: "sec-fetch-dest" };

const plain = (status: number, text: string) =>
  new Response(text, {
    status,
    headers: {
      ...VARY,
      "content-type": "text/plain; charset=utf-8",
      "access-control-allow-origin": "*",
    },
  });

/**
 * Serves a file of an app's version to its frame: the grant in the address signs it, for as long as
 * the person it was given to stays signed in and the app stays open to them. A path with no
 * file and no extension is the app's own address, answered with its `index.html`.
 */
export async function serveAppFrame(
  request: Request,
  deps: {
    db: Database;
    key: Buffer;
    /** The bridge script the page's head starts with. */
    bridge: string;
    /** The web origins that may draw the page. */
    ancestors: readonly string[];
    now?: number;
  },
): Promise<Response> {
  // The frame is where the page belongs: as a page of its own it could pass for Novogent's.
  if (request.headers.get("sec-fetch-dest") === "document")
    return plain(403, "This page opens only inside Novogent.");
  const url = new URL(request.url);
  const [rawVersion = "", grant = "", ...rest] = url.pathname.slice(PREFIX.length).split("/");
  const [end = "", mac = "", ...holder] = grant.split(".");
  let version: string;
  let viewer: string;
  let path: string;
  try {
    version = decodeURIComponent(rawVersion);
    viewer = decodeURIComponent(holder.join("."));
    path = rest.map(decodeURIComponent).join("/");
  } catch {
    return plain(400, "Bad address.");
  }
  const now = deps.now ?? Date.now();
  const userId = grantHolds(deps.key, assetScope(version, viewer), `${end}.${mac}`, now)
    ? await signedIn(deps.db, viewer, now)
    : null;
  if (!userId) return plain(403, "This address has expired. Open the app again.");
  const desk = appDesk(deps.db);
  const row = await desk.version(version);
  if (!row || row.removed) return plain(404, "This version of the app is gone.");
  const audience = await readAudience(deps.db, row.name);
  if (!opens(audience, { userId, owner: false, shared: false }))
    return plain(404, "This app is not open to you.");
  const named = path === "" ? "index.html" : path;
  const file =
    row.files[named] ?? (/\.[a-z0-9]+$/i.test(named) ? undefined : row.files["index.html"]);
  if (!file) return plain(404, "Not found.");
  const bytes = await desk.file(file.hash);
  if (!bytes) return plain(404, "Not found.");
  const entry = file === row.files["index.html"];
  const headers = new Headers({
    ...VARY,
    "content-type": file.type,
    "cache-control": entry ? "private, max-age=300" : "private, max-age=43200, immutable",
    "access-control-allow-origin": "*",
    "cross-origin-resource-policy": "cross-origin",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "content-security-policy": framePolicy(
      { host: url.host, folder: folderOf(version, `${end}.${mac}`, viewer) },
      row.network,
      deps.ancestors,
    ),
  });
  if (!entry) return new Response(new Uint8Array(bytes), { status: 200, headers });
  const scheme = url.searchParams.get("scheme") === "dark" ? "dark" : "light";
  const head =
    `<meta name="color-scheme" content="${scheme}">` +
    `<style>html{background:var(--background,Canvas);color:var(--foreground,CanvasText);` +
    `font-family:"Inter",system-ui,sans-serif;}</style>` +
    `<script>${deps.bridge.replace(/<\/(?=script)/gi, "<\\/")}</script>`;
  const page = bytes.toString("utf8");
  if (!row.files[PAGE_STYLES]) return new Response(withHead(page, head), { status: 200, headers });
  // A page a Bot wrote for a reply may be a fragment: it gets what the reply's frame gave it.
  const styled =
    `<meta name="viewport" content="width=device-width,initial-scale=1"><style>${PAGE_BASE}</style>` +
    `<link rel="stylesheet" href="${PAGE_STYLES}">`;
  const whole = withHead(page.replace(/^\s*<!doctype[^>]*>/i, ""), head + styled);
  return new Response(whole.replace(/^(?!<!doctype)/i, "<!doctype html>"), {
    status: 200,
    headers,
  });
}
