import type { AppHealth, BotApp, SignInFailure } from "@novogent/api/schemas/apps";

/** What the Bot page's Apps tile says under its label. */
export type AppsTileNote =
  | { key: "apps.tile.connecting" }
  | { key: "apps.tile.on"; count: number }
  | { key: "apps.tile.off" }
  | { key: "apps.tile.unavailable" };

export function appsTileNote(
  summary: { available: true; on: number; connecting: number } | { available: false },
): AppsTileNote {
  if (!summary.available) return { key: "apps.tile.unavailable" };
  if (summary.connecting > 0) return { key: "apps.tile.connecting" };
  if (summary.on > 0) return { key: "apps.tile.on", count: summary.on };
  return { key: "apps.tile.off" };
}

/** What the Bot page's Passwords tile says under its label. */
export type PasswordsTileNote =
  | { key: "passwords.tile.saved"; count: number }
  | { key: "passwords.tile.none" }
  | { key: "passwords.tile.unavailable" };

export function passwordsTileNote(
  summary: { available: true; saved: number } | { available: false },
): PasswordsTileNote {
  if (!summary.available) return { key: "passwords.tile.unavailable" };
  return summary.saved > 0
    ? { key: "passwords.tile.saved", count: summary.saved }
    : { key: "passwords.tile.none" };
}

/** One connected app's line on the Apps page, from most to least pressing. */
export type AppRowStatus = "signing-in" | "signin" | "down" | "checking" | "ok" | "off" | "managed";

export function appRowStatus(
  app: Pick<BotApp, "enabled" | "managed">,
  health: AppHealth | "checking" | undefined,
  signingIn: boolean,
): AppRowStatus {
  if (signingIn) return "signing-in";
  if (!app.enabled) return app.managed ? "managed" : "off";
  if (health === "signin" || health === "down") return health;
  if (health === "checking") return "checking";
  return app.managed ? "managed" : "ok";
}

export const APP_ROW_STATUS_KEYS = {
  "signing-in": "apps.status.signingIn",
  signin: "apps.status.signIn",
  down: "apps.status.down",
  checking: "apps.status.checking",
  ok: "apps.status.ok",
  off: "apps.status.off",
  managed: "apps.status.managed",
} as const satisfies Record<AppRowStatus, string>;

/**
 * What to tell the person when a sign-in did not finish. `secure` is whether this page is on https
 * or this computer: most apps send the person back only to such an address.
 */
export function signInFailureKey(reason: SignInFailure, secure: boolean) {
  switch (reason) {
    case "not_allowed":
      return "apps.failure.notAllowed" as const;
    case "insecure_return":
      return secure ? ("apps.failure.returnRefused" as const) : ("apps.failure.insecure" as const);
    case "expired":
      return "apps.failure.expired" as const;
    case "rejected":
      return "apps.failure.rejected" as const;
    case "failed":
      return "apps.failure.failed" as const;
  }
}

/** Whether an address counts as secure for a sign-in's return: https, or this computer. */
export function isSecureReturn(url: { protocol: string; hostname: string }): boolean {
  return url.protocol === "https:" || /^(localhost|127\.0\.0\.1|\[::1\]|::1)$/.test(url.hostname);
}
