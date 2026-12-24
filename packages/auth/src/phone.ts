import { createHash, randomBytes } from "node:crypto";

import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint, sessionMiddleware } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import z from "zod";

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

/**
 * Pairing a phone: a signed-in device shows a code, and the phone that scans it gets a sign-in of
 * its own, one more device in the person's list. A code works once and for a few minutes, and ends
 * with the sign-in it was made in. It travels in a body, never in a URL the server would log.
 * `addresses` are where the phone finds this server; without one no code is made.
 */
export function phonePairing(addresses: readonly string[]): BetterAuthPlugin {
  return {
    id: "novogent-phone-pairing",
    rateLimit: [
      { pathMatcher: (path) => path === "/phone/pairing-code", window: 600, max: 20 },
      { pathMatcher: (path) => path === "/phone/pair", window: 60, max: 10 },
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
    },
  };
}
