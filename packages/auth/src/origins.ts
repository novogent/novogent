export type AuthConfig = {
  NODE_ENV: "development" | "production" | "test";
  BETTER_AUTH_URL: string;
  BETTER_AUTH_SECRET: string;
  CORS_ORIGIN: string;
  /** Comma-separated extra origins (tunnel domain, desktop shell). */
  TRUSTED_ORIGINS?: string;
  /** The code the installation's first sign-up must carry; without one, the first sign-up is open. */
  NOVOGENT_OWNER_CODE?: string;
};

/** Origins of the Expo development apps; trusted only while developing. */
const DEVELOPMENT_ORIGINS = ["exp://", "http://localhost:5733"];

/**
 * Every origin the server trusts for sign-in and cross-origin calls: the web app, the configured
 * extra origins, the native app scheme, and the Expo development origins in development only.
 */
export function trustedOriginsFor(env: AuthConfig): string[] {
  const extra = (env.TRUSTED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  for (const origin of extra) {
    if (!/^[a-z][a-z0-9+.-]*:\/\/\S*$/i.test(origin)) {
      throw new Error(
        `TRUSTED_ORIGINS: "${origin}" is not an origin such as https://novogent.example`,
      );
    }
  }
  const development = env.NODE_ENV === "development" ? DEVELOPMENT_ORIGINS : [];
  return [...new Set([env.CORS_ORIGIN, ...extra, "novogent://", ...development])];
}

/**
 * The http(s) addresses sign-in answers at: the server's own, the web app's and the extra trusted
 * ones. Each request's base URL, and with it the passkeys' site, is the one of these it names.
 */
export function signInOriginsFor(env: AuthConfig): string[] {
  const origins = [env.BETTER_AUTH_URL, ...trustedOriginsFor(env)]
    .filter((origin) => /^https?:\/\//i.test(origin))
    .map((origin) => new URL(origin).origin);
  return [...new Set(origins)];
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * The addresses a pairing code tells a phone, https first. This computer's own loopback names mean
 * the phone itself there, so they count only in development, where a simulator shares them.
 */
export function phoneAddressesFor(env: AuthConfig): string[] {
  const origins = signInOriginsFor(env).filter(
    (origin) =>
      !DEVELOPMENT_ORIGINS.includes(origin) &&
      (env.NODE_ENV !== "production" || !LOOPBACK.has(new URL(origin).hostname)),
  );
  const secure = (origin: string) => origin.startsWith("https:");
  return [...origins.filter(secure), ...origins.filter((origin) => !secure(origin))];
}

/**
 * The hosts (`name:port`) of the plain http sign-in addresses outside this computer, such as a
 * local network address. A browser keeps no Secure cookie from them; it does from localhost.
 */
export function plainHostsFor(env: AuthConfig): Set<string> {
  return new Set(
    signInOriginsFor(env)
      .map((origin) => new URL(origin))
      .filter((url) => url.protocol === "http:" && !LOOPBACK.has(url.hostname))
      .map((url) => url.host),
  );
}
