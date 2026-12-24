import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import { expo } from "@better-auth/expo";
import type { Database } from "@novogent/db";
import * as schema from "@novogent/db/schema/auth";
import { betterAuth } from "better-auth";

import { accessRules } from "./access";
import { desktopSignIn } from "./desktop";
import {
  phoneAddressesFor,
  plainHostsFor,
  signInOriginsFor,
  trustedOriginsFor,
  type AuthConfig,
} from "./origins";
import { passkeys } from "./passkeys";
import { passwordFallback } from "./password";
import { phonePairing } from "./phone";
import { signInLimits } from "./rate-limit";
import { authenticatorCodes, UNUSED_TWO_FACTOR_PATHS } from "./two-factor";

export { trustedOriginsFor, type AuthConfig };

/** Where `createSignIn` tells better-auth the caller's address; it replaces what a caller sends. */
const CLIENT_ADDRESS = "x-novogent-client-address";
/** The `address:port` of this computer the caller reached; it too replaces what a caller sends. */
const REACHED_ADDRESS = "x-novogent-reached-address";

/**
 * The cookies a sign-in sets: Secure, for every https address and for localhost, or plain, for an
 * http address on the local network, where a browser drops a Secure cookie and with it the session.
 */
export type CookieSecurity = "secure" | "plain";

/** What better-auth serves and no Novogent client asks for; each would only be one more way in. */
const UNUSED_PATHS = [
  "/account-info",
  "/change-email",
  "/delete-user",
  "/get-access-token",
  "/link-social",
  "/refresh-token",
  "/request-password-reset",
  "/reset-password",
  "/send-verification-email",
  "/sign-in/social",
  "/unlink-account",
  "/update-session",
  "/verify-email",
  "/verify-password",
];

export function createAuth(
  env: AuthConfig,
  database: Database,
  cookies: CookieSecurity = "secure",
) {
  // Accounts the passkey sign-up admitted itself; the sign-up rules let each through once.
  const admitted = new Set<string>();
  return betterAuth({
    database: drizzleAdapter(database, {
      provider: "sqlite",
      schema,
    }),
    trustedOrigins: trustedOriginsFor(env),
    rateLimit: { enabled: env.NODE_ENV === "production", customStorage: signInLimits(database) },
    emailAndPassword: { enabled: true },
    disabledPaths: [...UNUSED_PATHS, ...UNUSED_TWO_FACTOR_PATHS],
    user: {
      additionalFields: {
        // Set on the installation's owners: its first account, and each person an owner made one
        // (`transfer.setOwner`). Members leave it empty; a request can never set it.
        superadmin: {
          type: "boolean",
          required: false,
          input: false,
        },
        // Set while an owner keeps the account closed (`people.close`): it signs in nowhere, and
        // nothing runs for it. Its access stays on record for the day it is opened again.
        closedAt: {
          type: "date",
          required: false,
          input: false,
        },
      },
    },
    ...accessRules(database, admitted, env.NOVOGENT_OWNER_CODE),
    secret: env.BETTER_AUTH_SECRET,
    // One server answers at several trusted addresses (localhost, a LAN name, a tunnel domain), each
    // with its own cookies and passkeys; a request naming any other host is answered as BETTER_AUTH_URL.
    baseURL: { allowedHosts: signInOriginsFor(env), fallback: env.BETTER_AUTH_URL },
    advanced: {
      ipAddress: { ipAddressHeaders: [CLIENT_ADDRESS] },
      ...(cookies === "secure"
        ? { defaultCookieAttributes: { sameSite: "none", secure: true, httpOnly: true } }
        : {
            // SameSite=None needs Secure; the web app on such an address is the server's own site.
            useSecureCookies: false,
            defaultCookieAttributes: { sameSite: "lax", secure: false, httpOnly: true },
          }),
    },
    plugins: [
      expo(),
      ...passkeys(database, admitted, env.NOVOGENT_OWNER_CODE),
      passwordFallback(),
      ...authenticatorCodes(),
      ...desktopSignIn(env.CORS_ORIGIN),
      phonePairing(phoneAddressesFor(env), {
        caller: CLIENT_ADDRESS,
        reached: REACHED_ADDRESS,
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
export type Session = Auth["$Infer"]["Session"];

/** Sign-in for every address the server answers at, each with the cookies its browsers keep. */
export interface SignIn {
  /**
   * Answers a request to `/api/auth/*` from `address`, which its sign-in limits count by. `reached`
   * is the `address:port` of this computer it came in at.
   */
  handler(request: Request, address: string, reached?: string): Promise<Response>;
  /** The session the request's cookies carry, or null. */
  getSession(headers: Headers): Promise<Session | null>;
}

/**
 * One server answers at localhost, https addresses and plain http addresses on the local network.
 * A request naming one of the plain hosts signs in with plain cookies, every other one with Secure
 * cookies; both read the same accounts and sessions.
 */
export function createSignIn(env: AuthConfig, database: Database): SignIn {
  const secure = createAuth(env, database, "secure");
  const hosts = plainHostsFor(env);
  const plain = hosts.size > 0 ? createAuth(env, database, "plain") : secure;
  const authFor = (headers: Headers) =>
    hosts.has(headers.get("host")?.toLowerCase() ?? "") ? plain : secure;
  return {
    handler: (request, address, reached = "") => {
      request.headers.set(CLIENT_ADDRESS, address);
      request.headers.set(REACHED_ADDRESS, reached);
      return authFor(request.headers).handler(request);
    },
    getSession: (headers) => authFor(headers).api.getSession({ headers }),
  };
}
