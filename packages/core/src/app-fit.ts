import { compareVersions } from "./settings/whats-new.ts";

/** The oldest server the phone app can use. Raise it when the app starts to need a newer one. */
export const OLDEST_SERVER = "0.0.7";

/** Whether the app and the server can work together, and if not, which of the two has to update. */
export type AppFit = "fits" | "serverTooOld" | "appTooOld";

const VERSION = /^\d+\.\d+\.\d+$/;
const isVersion = (value: unknown): value is string =>
  typeof value === "string" && VERSION.test(value);

/**
 * Reads the versions of `access.status`. A server from before they were in the answer names none,
 * so one that is missing or unreadable means the server is too old.
 */
export function appFit(
  app: string,
  server: { version?: unknown; oldestApp?: unknown },
  oldestServer = OLDEST_SERVER,
): AppFit {
  if (!isVersion(server.version) || !isVersion(server.oldestApp)) return "serverTooOld";
  if (compareVersions(server.version, oldestServer) < 0) return "serverTooOld";
  return compareVersions(app, server.oldestApp) < 0 ? "appTooOld" : "fits";
}

/**
 * Whether the app should take its code from this server from now on. With several workspaces the
 * newest release serves them all, so an app that has a source leaves it only for a newer one: the
 * update library takes code of any age after its address changed (ADR-033).
 */
export function takesCodeFrom(
  app: string,
  server: { version?: unknown },
  hasSource: boolean,
): boolean {
  if (!isVersion(server.version)) return false;
  const ahead = compareVersions(server.version, app);
  return hasSource ? ahead > 0 : ahead >= 0;
}
