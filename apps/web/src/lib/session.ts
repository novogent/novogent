import { forgetUnsaved } from "@novogent/core/queries";
import { queryOptions } from "@tanstack/react-query";

import { authClient } from "./auth-client";

/** No answer about the session: the server is restarting, updating or out of reach. */
export class SessionUnreachable extends Error {
  constructor() {
    super("The server gave no answer about the session");
  }
}

// Beside the query cache, which forgets whatever no screen shows when a person's access changes.
let lastAnswer: typeof authClient.$Infer.Session | null = null;

/** The session of the server's last answer, or null when it named none or the person signed out. */
export const lastSession = () => lastAnswer;

/** Drops the last answer and whatever they typed and did not save: the person signed out here. */
export function forgetSession(): void {
  lastAnswer = null;
  forgetUnsaved();
}

/** This browser's session as the server reports it, or null once the server says there is none. */
async function askSession() {
  const answer = await authClient.getSession().catch(() => null);
  if (!answer || answer.error) throw new SessionUnreachable();
  lastAnswer = answer.data;
  return answer.data;
}

/**
 * The session question every signed-in page and the sign-in ask. A server that cannot answer
 * throws rather than reading as signed out, so a restart never ends a session that still holds.
 * Retries settle at every four seconds; `networkMode: "always"` counts an offline browser as no
 * answer instead of pausing the question until it is back online.
 */
export const sessionQuery = queryOptions({
  queryKey: ["auth", "session"],
  queryFn: askSession,
  retryDelay: (failures) => Math.min(1000 * 2 ** failures, 4000),
  networkMode: "always",
});

const ORIGIN = "http://novogent.invalid";

/**
 * `value` as an address inside this app to return to after signing in, or undefined when it is
 * none: a full URL, `//host` and `/\host` leave the app, and the home and /login need no return.
 */
export function returnTo(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.startsWith("/") || value.length > 2000) return undefined;
  let url: URL;
  try {
    url = new URL(value, ORIGIN);
  } catch {
    return undefined;
  }
  if (url.origin !== ORIGIN || url.pathname === "/login") return undefined;
  const path = url.pathname + url.search + url.hash;
  // The parser folds `/.//host` into `//host`, which a browser would read as another site.
  return path === "/" || path.startsWith("//") ? undefined : path;
}
