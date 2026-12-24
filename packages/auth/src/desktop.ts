import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { deviceAuthorization } from "better-auth/plugins";

import { DESKTOP_CLIENT_ID, PHONE_CLIENT_ID } from "./codes";
import { requireRecentSignIn } from "./recent-sign-in";

/** How long an expired code stays, so a desktop still asking is told that it expired. */
const EXPIRED_KEPT_MS = 60 * 60 * 1000;

/**
 * App sign-in through the person's own browser, where passkeys work: the desktop or phone app asks for
 * a code, the browser page `/device` on the web address shows it, and the signed-in person
 * approves it there. The desktop app then gets a sign-in of its own, so it is one more device in
 * the person's list and closes on its own.
 */
export function desktopSignIn(webOrigin: string): BetterAuthPlugin[] {
  const deliver: BetterAuthPlugin = {
    id: "novogent-desktop-sign-in",
    // Anyone may ask for a code, and each one is a row.
    rateLimit: [{ pathMatcher: (path) => path === "/device/code", window: 600, max: 20 }],
    hooks: {
      before: [
        {
          matcher: (ctx) => ctx.path === "/device/code",
          handler: createAuthMiddleware(async (ctx) => {
            // better-auth stores these as sent, whatever their length; the desktop app sends neither.
            if (ctx.body?.scope !== undefined || ctx.body?.user_id !== undefined)
              throw new APIError("BAD_REQUEST", { message: "A code takes only its client." });
            await ctx.context.adapter.deleteMany({
              model: "deviceCode",
              where: [
                {
                  field: "expiresAt",
                  operator: "lt",
                  value: new Date(Date.now() - EXPIRED_KEPT_MS),
                },
              ],
            });
          }),
        },
        {
          // Approving makes a new sign-in, which counts as recent everywhere; an old session that
          // could approve one would pass every check that asks for a recent sign-in.
          matcher: (ctx) => ctx.path === "/device/approve",
          handler: createAuthMiddleware(async (ctx) => {
            requireRecentSignIn(ctx, await getSessionFromCtx(ctx));
          }),
        },
      ],
      after: [
        {
          // The answer that ends the wait carries the new session as an httpOnly cookie for the
          // desktop window instead of its token in the body, where the page's script would see it.
          matcher: (ctx) => ctx.path === "/device/token",
          handler: createAuthMiddleware(async (ctx) => {
            const signedIn = ctx.context.newSession;
            if (!signedIn) return;
            await setSessionCookie(ctx, signedIn);
            return ctx.json({ signedIn: true });
          }),
        },
      ],
    },
  };
  return [
    deviceAuthorization({
      validateClient: (clientId) => clientId === DESKTOP_CLIENT_ID || clientId === PHONE_CLIENT_ID,
      verificationUri: new URL("/device", webOrigin).toString(),
      expiresIn: "10m",
      interval: "5s",
    }),
    deliver,
  ];
}
