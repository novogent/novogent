import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { twoFactor } from "better-auth/plugins/two-factor";

import { requireRecentSignIn } from "./recent-sign-in";

/** What better-auth serves for codes sent by email or SMS, and the secret of a finished setup. */
export const UNUSED_TWO_FACTOR_PATHS = [
  "/two-factor/get-totp-uri",
  "/two-factor/send-otp",
  "/two-factor/verify-otp",
];

const CHANGES = new Set([
  "/two-factor/enable",
  "/two-factor/disable",
  "/two-factor/generate-backup-codes",
]);

/**
 * A code of an authenticator app after the password, with backup codes for a lost phone. It guards
 * password sign-ins only: a passkey proves the device by itself, and a browser that is signed in
 * approves the desktop app and a phone. Turning it on or off and making new backup codes need a
 * recent sign-in and the password.
 */
export function authenticatorCodes() {
  const recent: BetterAuthPlugin = {
    id: "novogent-two-factor",
    hooks: {
      before: [
        {
          matcher: (ctx) => CHANGES.has(ctx.path ?? ""),
          handler: createAuthMiddleware(async (ctx) => {
            requireRecentSignIn(ctx, await getSessionFromCtx(ctx));
          }),
        },
      ],
    },
  };
  return [recent, twoFactor({ issuer: "Novogent" })] as const;
}
