import { profileName } from "./company/identity";
import { createHash } from "node:crypto";

import { NoSuchBot, profiles, type HermesHub } from "@novogent/hermes";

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
 * Serves a Bot's picture to a signed-in person. Another Hermes app may change the picture without
 * changing its address, so each load asks again and an unchanged picture answers 304.
 */
export async function serveBotImage(
  request: Request,
  deps: {
    signedIn: boolean;
    hermes: (botId: string) => Promise<HermesHub>;
    botId: string | undefined;
  },
): Promise<Response> {
  if (!deps.signedIn) return plain(401, "Sign in first.");
  const botId = botIdSchema.safeParse(deps.botId);
  if (!botId.success) return plain(404, "Not found.");
  const hub = await deps.hermes(botId.data).catch((error: unknown) => {
    if (error instanceof NoSuchBot) return null;
    throw error;
  });
  if (!hub) return plain(404, "Not found.");
  const image = await profiles.readProfileImage(hub, profileName(hub, botId.data));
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
