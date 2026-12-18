import { BASE_ERROR_CODES } from "@better-auth/core/error";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint, freshSessionMiddleware } from "better-auth/api";
import z from "zod";

/**
 * A fallback password for an account that has none, such as one created with a passkey, so the
 * person can still sign in where passkeys do not work (the desktop app, an IP address). better-auth
 * keeps its own `setPassword` server-only; this endpoint is the same operation behind a recent
 * sign-in, since a password added from a stolen session would outlive that session.
 */
export function passwordFallback(): BetterAuthPlugin {
  return {
    id: "novogent-password-fallback",
    endpoints: {
      setFallbackPassword: createAuthEndpoint(
        "/password/set",
        {
          method: "POST",
          body: z.object({ newPassword: z.string() }),
          use: [freshSessionMiddleware],
        },
        async (ctx) => {
          const { newPassword } = ctx.body;
          const { minPasswordLength, maxPasswordLength } = ctx.context.password.config;
          if (newPassword.length < minPasswordLength)
            throw APIError.from("BAD_REQUEST", BASE_ERROR_CODES.PASSWORD_TOO_SHORT);
          if (newPassword.length > maxPasswordLength)
            throw APIError.from("BAD_REQUEST", BASE_ERROR_CODES.PASSWORD_TOO_LONG);
          const userId = ctx.context.session.user.id;
          const account = await ctx.context.internalAdapter.findCredentialAccount(userId);
          if (account?.password)
            throw APIError.from("BAD_REQUEST", BASE_ERROR_CODES.PASSWORD_ALREADY_SET);
          const password = await ctx.context.password.hash(newPassword);
          if (account) await ctx.context.internalAdapter.updateAccount(account.id, { password });
          else
            await ctx.context.internalAdapter.linkAccount({
              userId,
              providerId: "credential",
              accountId: userId,
              password,
            });
          return ctx.json({ status: true });
        },
      ),
    },
  };
}
