import type { Access } from "./access/access";
import type { CompanyHermes } from "./company/installations";
import { BindingError } from "./company/bindings";
import { refused } from "./files/downloads";
import { isPortrait } from "./schemas/picture";
import { profileName } from "./company/identity";
import { createHash } from "node:crypto";

import { NoSuchBot, profiles } from "@novogent/hermes";

import { botIdSchema } from "./schemas/bots";

/** Where the server serves the picture a Bot wears, for an <img> signed by the session cookie. */
export const BOT_IMAGE_ROUTE = "/bot-images/:bot";

/**
 * The address of a Bot's picture: `version` is when Novogent last set it, so a new picture gets a
 * new address and every open client loads it.
 */
export const botImagePath = (botId: string, version: number) =>
  `/bot-images/${encodeURIComponent(botId)}?v=${version}`;

const plain = (status: number, text: string) =>
  new Response(text, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

/**
 * Serves a Bot's picture to a person who sees the Bot. Another Hermes app may change the picture without
 * changing its address, so each load asks again and an unchanged picture answers 304.
 */
export async function serveBotImage(
  request: Request,
  deps: {
    access: Access | null;
    installations: CompanyHermes;
    botId: string | undefined;
  },
): Promise<Response> {
  if (!deps.access?.person) return plain(401, "Sign in first.");
  const botId = botIdSchema.safeParse(deps.botId);
  if (!botId.success || !deps.access.sees(botId.data)) return plain(404, "Not found.");
  const read = async () => {
    const remote = await deps.installations.remoteBinding(botId.data);
    if (remote) {
      const file = await remote.home.download(remote.bot, { door: "portrait" }, request.signal);
      await remote.verify();
      if (file.kind !== "portrait") throw new BindingError("mismatch");
      return { bytes: file.bytes, type: file.mime };
    }
    const hub = await deps.installations.resolve(botId.data);
    const image = await profiles.readProfileImage(hub, profileName(hub, botId.data));
    return image && isPortrait(image.data) ? image : null;
  };
  const image = await read().catch((error: unknown) => {
    if (error instanceof NoSuchBot || refused(error)) return null;
    if (error instanceof BindingError) return error.reason === "unreachable" ? "offline" : null;
    throw error;
  });
  if (image === "offline") return plain(503, "Unavailable.");
  if (!image) return plain(404, "Not found.");
  const etag = `"${createHash("sha256").update(image.bytes).digest("base64url").slice(0, 27)}"`;
  const headers = new Headers({
    etag,
    "cache-control": "private, no-cache",
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox",
    "cross-origin-resource-policy": "same-site",
  });
  if (request.headers.get("if-none-match") === etag)
    return new Response(null, { status: 304, headers });
  headers.set("content-type", image.type);
  headers.set("content-length", String(image.bytes.byteLength));
  return new Response(image.bytes, { status: 200, headers });
}
