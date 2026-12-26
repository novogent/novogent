import { createHash, createHmac, randomBytes } from "node:crypto";
import { BlockList, isIP } from "node:net";

import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint, sessionMiddleware } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import z from "zod";

import { addressProofText, endProofText } from "./codes";
import { requireRecentSignIn } from "./recent-sign-in";

/** How long a pairing code can be scanned; it is on a screen for as long. */
const PAIRING_LIFETIME_MS = 5 * 60 * 1000;

const CODE_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** The code itself is stored nowhere: whoever reads the database cannot sign in with it. */
const pairingKey = (code: string) =>
  `novogent-phone-pairing:${createHash("sha256").update(code).digest("base64url")}`;

/** Who made a code, and the sign-in it was made in, by its id and never its token. */
const pairingSchema = z.object({ userId: z.string().min(1), sessionId: z.string().min(1) });

const pairingInvalid = () =>
  APIError.from("BAD_REQUEST", {
    code: "PAIRING_CODE_INVALID",
    message: "The pairing code has expired or was already used; make a new one.",
  });

const signed = (key: string, text: string) => createHmac("sha256", key).update(text).digest("hex");

/**
 * What a phone keeps to believe that its sign-in is over. The sign-in's own token is gone by then,
 * so the server makes this key again from the sign-in's id.
 */
const endKey = (secret: string, sessionId: string) =>
  signed(secret, `novogent-phone-sign-in-end:${sessionId}`);

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

const own = new BlockList();
for (const [address, bits] of [
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16],
] as const)
  own.addSubnet(address, bits, "ipv4");
own.addSubnet("fc00::", 7, "ipv6");
own.addSubnet("fe80::", 10, "ipv6");

const loopback = new BlockList();
loopback.addSubnet("127.0.0.0", 8, "ipv4");
loopback.addAddress("::1", "ipv6");

const within = (list: BlockList, address: string) => {
  const family = isIP(address);
  return family !== 0 && list.check(address, family === 4 ? "ipv4" : "ipv6");
};

const FORWARDED = [
  "forwarded",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-real-ip",
  "cf-connecting-ip",
];

/**
 * Whether a phone on this server's own network asked it directly at `origin`. A machine on another
 * network that holds the same home address could pass the question on through the tunnel, a proxy
 * or an open port, and would be answered there.
 */
function askedDirectly(headers: Headers, address: string, origin: string): boolean {
  const { host, hostname } = new URL(origin);
  if (headers.get("host")?.toLowerCase() !== host) return false;
  if (FORWARDED.some((name) => headers.has(name))) return false;
  return within(LOOPBACK_HOSTS.has(hostname) ? loopback : own, address);
}

/**
 * Pairing a phone: a signed-in device shows a code, and the phone that scans it gets a sign-in of
 * its own, one more device in the person's list. A code works once and for a few minutes, and ends
 * with the sign-in it was made in. It travels in a body, never in a URL the server would log.
 * `addresses` are where the phone finds this server; without one no code is made.
 */
export function phonePairing(
  addresses: readonly string[],
  /**
   * The headers that hold both ends of the connection, written by the server itself: the caller's
   * address, and the `address:port` of this computer it reached.
   */
  ends: { caller: string; reached: string },
): BetterAuthPlugin {
  return {
    id: "novogent-phone-pairing",
    rateLimit: [
      { pathMatcher: (path) => path === "/phone/pairing-code", window: 600, max: 20 },
      { pathMatcher: (path) => path === "/phone/pair", window: 60, max: 10 },
      { pathMatcher: (path) => path === "/phone/prove", window: 60, max: 60 },
    ],
    endpoints: {
      createPhonePairingCode: createAuthEndpoint(
        "/phone/pairing-code",
        { method: "POST", use: [sessionMiddleware] },
        async (ctx) => {
          const { session } = ctx.context.session;
          // The phone's sign-in is a new one and counts as recent everywhere.
          requireRecentSignIn(ctx, { session });
          if (addresses.length === 0) return ctx.json({ addresses, code: null, expiresAt: null });
          const code = randomBytes(32).toString("base64url");
          const expiresAt = new Date(Date.now() + PAIRING_LIFETIME_MS);
          await ctx.context.internalAdapter.createVerificationValue({
            identifier: pairingKey(code),
            value: JSON.stringify({ userId: session.userId, sessionId: session.id }),
            expiresAt,
          });
          return ctx.json({ addresses, code, expiresAt });
        },
      ),
      pairPhone: createAuthEndpoint(
        "/phone/pair",
        { method: "POST", body: z.object({ code: z.string().regex(CODE_PATTERN) }) },
        async (ctx) => {
          const adapter = ctx.context.internalAdapter;
          const row = await adapter.consumeVerificationValue(pairingKey(ctx.body.code));
          if (!row || row.expiresAt.getTime() <= Date.now()) throw pairingInvalid();
          const made = pairingSchema.parse(JSON.parse(row.value));
          const maker = await ctx.context.adapter.findOne<{ expiresAt: Date }>({
            model: "session",
            where: [
              { field: "id", value: made.sessionId },
              { field: "userId", value: made.userId },
            ],
          });
          const user = await adapter.findUserById(made.userId);
          if (!maker || maker.expiresAt.getTime() <= Date.now() || !user) throw pairingInvalid();
          const session = await adapter.createSession(user.id);
          await setSessionCookie(ctx, { session, user });
          return ctx.json({ signedIn: true });
        },
      ),
      /** Every address the phone may use, which the owner can change after it was paired, and its end key. */
      readPhoneAddresses: createAuthEndpoint(
        "/phone/addresses",
        { method: "GET", use: [sessionMiddleware] },
        async (ctx) =>
          ctx.json({ addresses, end: endKey(ctx.context.secret, ctx.context.session.session.id) }),
      ),
      /**
       * Shows a phone that this server knows its sign-in, before it sends it to another of its
       * addresses, or that the sign-in is over. A certificate already proves who is asked at an https
       * one, so the answer there says only that the address is this server's.
       */
      provePhoneAddress: createAuthEndpoint(
        "/phone/prove",
        {
          method: "POST",
          body: z.object({
            session: z.string().min(1).max(100),
            nonce: z.string().min(16).max(100),
            origin: z.string().max(300),
          }),
        },
        async (ctx) => {
          const { session: id, nonce, origin } = ctx.body;
          const headers = ctx.headers ?? new Headers();
          const own = origin.startsWith("https:") && addresses.includes(origin);
          const direct =
            // An address the owner did not name is this server's own when the caller reached it there.
            (addresses.includes(origin) || origin === `http://${headers.get(ends.reached)}`) &&
            askedDirectly(headers, headers.get(ends.caller) ?? "", origin);
          if (!own && !direct)
            throw APIError.from("FORBIDDEN", {
              code: "ADDRESS_NOT_PROVEN",
              message: "This server does not prove itself here.",
            });
          const session = await ctx.context.adapter.findOne<{ token: string; expiresAt: Date }>({
            model: "session",
            where: [{ field: "id", value: id }],
          });
          return ctx.json(
            session && session.expiresAt.getTime() > Date.now()
              ? { proof: signed(session.token, addressProofText(origin, nonce)) }
              : { ended: signed(endKey(ctx.context.secret, id), endProofText(origin, nonce)) },
          );
        },
      ),
    },
  };
}
