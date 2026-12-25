import type {
  BotConnection,
  ConnectionHealth,
  SignInFailure,
} from "@novogent/api/schemas/connections";

/** What the Bot page's Connections tile says under its label. */
export type ConnectionsTileNote =
  | { key: "connections.tile.connecting" }
  | { key: "connections.tile.on"; count: number }
  | { key: "connections.tile.off" }
  | { key: "connections.tile.unavailable" };

export function connectionsTileNote(
  summary: { available: true; on: number; connecting: number } | { available: false },
): ConnectionsTileNote {
  if (!summary.available) return { key: "connections.tile.unavailable" };
  if (summary.connecting > 0) return { key: "connections.tile.connecting" };
  if (summary.on > 0) return { key: "connections.tile.on", count: summary.on };
  return { key: "connections.tile.off" };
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

/** One connection's line on the Connections page, from most to least pressing. */
export type ConnectionRowStatus =
  | "signing-in"
  | "signin"
  | "down"
  | "checking"
  | "ok"
  | "off"
  | "managed";

export function connectionRowStatus(
  connection: Pick<BotConnection, "enabled" | "managed" | "out">,
  health: ConnectionHealth | "checking" | undefined,
  signingIn: boolean,
): ConnectionRowStatus {
  if (signingIn) return "signing-in";
  if (!connection.enabled) return connection.managed ? "managed" : "off";
  if (health === "signin" || health === "down") return health;
  // Until it is asked now, what Hermes met the last time it used it stands.
  if (health !== "ok" && connection.out) return connection.out;
  if (health === "checking") return "checking";
  return connection.managed ? "managed" : "ok";
}

export const CONNECTION_ROW_STATUS_KEYS = {
  "signing-in": "connections.status.signingIn",
  signin: "connections.status.signIn",
  down: "connections.status.down",
  checking: "connections.status.checking",
  ok: "connections.status.ok",
  off: "connections.status.off",
  managed: "connections.status.managed",
} as const satisfies Record<ConnectionRowStatus, string>;

/**
 * What to tell the person when a sign-in did not finish. `secure` is whether this page is on https
 * or this computer: most services send the person back only to such an address.
 */
export function signInFailureKey(reason: SignInFailure, secure: boolean) {
  switch (reason) {
    case "not_allowed":
      return "connections.failure.notAllowed" as const;
    case "insecure_return":
      return secure
        ? ("connections.failure.returnRefused" as const)
        : ("connections.failure.insecure" as const);
    case "expired":
      return "connections.failure.expired" as const;
    case "rejected":
      return "connections.failure.rejected" as const;
    case "failed":
      return "connections.failure.failed" as const;
  }
}

/** Whether an address counts as secure for a sign-in's return: https, or this computer. */
export function isSecureReturn(url: { protocol: string; hostname: string }): boolean {
  return url.protocol === "https:" || /^(localhost|127\.0\.0\.1|\[::1\]|::1)$/.test(url.hostname);
}
