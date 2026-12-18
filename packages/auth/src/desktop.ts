import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { deviceAuthorization } from "better-auth/plugins";

import { DESKTOP_CLIENT_ID } from "./codes";

/**
 * Desktop sign-in through the person's own browser, where passkeys work: the desktop app asks for
 * a code, the browser page `/device` on the web address shows it, and the signed-in person
 * approves it there. The desktop app then gets a sign-in of its own, so it is one more device in
 * the person's list and closes on its own.
 */
export function desktopSignIn(webOrigin: string): BetterAuthPlugin[] {
  const deliver: BetterAuthPlugin = {
    id: "novogent-desktop-sign-in",
    hooks: {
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
      validateClient: (clientId) => clientId === DESKTOP_CLIENT_ID,
      verificationUri: new URL("/device", webOrigin).toString(),
      expiresIn: "10m",
      interval: "5s",
    }),
    deliver,
  ];
}
