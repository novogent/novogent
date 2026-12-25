import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";

import { type Addresses, parsePhone } from "./address.ts";
import type { AppleAnswer, AppleNote } from "./apple.ts";
import { signedBy } from "./vapid.ts";

/** Apple takes 4096 bytes, of which the text around the note needs up to 200. */
const LARGEST_NOTE = Math.floor(((4096 - 200) * 3) / 4);
const LONGEST_SECONDS = 30 * 24 * 60 * 60;
/** Notes one phone gets in a minute; a server sends far fewer to a person. */
const PER_MINUTE = 60;
const MINUTE = 60_000;

/**
 * What the phone shows when its extension could not read the note. Its text is also the key of the
 * app's own translation (`phonePermissions.news` in packages/i18n), which the phone puts in its place.
 */
export const GENERAL = "You have news. Open Novogent to see it.";

/** The addresses that Apple will never deliver to again. */
const GONE = new Set(["Unregistered", "ExpiredToken", "BadDeviceToken", "DeviceTokenNotForTopic"]);

export interface RelayOptions {
  /** The relay's own public origin, which its addresses begin with and every sender signs for. */
  origin: string;
  addresses: Addresses;
  send: (note: AppleNote) => Promise<AppleAnswer>;
  now?: () => number;
  /** Hears of Apple's refusals; it never gets an address or a note. */
  log?: (line: string) => void;
}

/**
 * A Web Push service (RFC 8030) whose devices are iPhones. A server sends to it as it sends to a
 * browser's: encrypted for the phone alone and signed with the key the phone signed up with. The
 * relay cannot read a note and keeps neither notes nor addresses.
 */
export function createRelay({ origin, addresses, send, now = Date.now, log }: RelayOptions): Hono {
  const app = new Hono();
  let minute = { at: 0, counts: new Map<string, number>() };

  const tooMany = (address: string): boolean => {
    const at = Math.floor(now() / MINUTE);
    if (minute.at !== at) minute = { at, counts: new Map() };
    const count = (minute.counts.get(address) ?? 0) + 1;
    minute.counts.set(address, count);
    return count > PER_MINUTE;
  };

  app.get("/health", (c) => c.json({ ok: true }));

  app.post("/subscribe", bodyLimit({ maxSize: 1024 }), async (c) => {
    const phone = parsePhone(await c.req.json().catch(() => null));
    if (!phone) return c.json({ error: "bad phone" }, 400);
    return c.json({ endpoint: `${origin}/push/${addresses.seal(phone)}` });
  });

  app.post("/push/:address", bodyLimit({ maxSize: LARGEST_NOTE }), async (c) => {
    const address = c.req.param("address");
    const phone = addresses.open(address);
    if (!phone) return c.body(null, 410);
    if (!signedBy(c.req.header("authorization"), phone.sender, origin, now()))
      return c.body(null, 403);
    if (c.req.header("content-encoding") !== "aes128gcm") return c.body(null, 415);
    if (tooMany(address)) return c.body(null, 429);
    const note = Buffer.from(await c.req.arrayBuffer());
    if (note.length === 0) return c.body(null, 400);
    const ttl = Math.min(Math.max(Number(c.req.header("ttl")) || 0, 0), LONGEST_SECONDS);
    const answer = await send({
      phone,
      payload: JSON.stringify({
        aps: { alert: { title: "Novogent", "loc-key": GENERAL }, "mutable-content": 1 },
        note: note.toString("base64"),
      }),
      expires: ttl === 0 ? 0 : Math.floor(now() / 1000) + Math.floor(ttl),
      urgent: c.req.header("urgency") === "high",
    });
    if (answer.status === 200) return c.body(null, 201);
    if (answer.reason && GONE.has(answer.reason)) return c.body(null, 410);
    log?.(`apple answered ${answer.status} ${answer.reason ?? ""}`.trim());
    // Never Apple's own 403: a server takes that for a refusal of its key and forgets the phone.
    return c.body(null, answer.status === 429 ? 429 : 502);
  });

  return app;
}
