import type { AppRouterClient } from "@novogent/api/routers/index";
import type { SignInReturn } from "@novogent/api/schemas/connections";
import { ORPCError } from "@orpc/client";

/** What a service adds to the return address: its one-time answer to a connection's sign-in. */
export interface SignInAnswer {
  code?: string;
  state?: string;
  error?: string;
  iss?: string;
}

/** How a returned sign-in went for whoever brought it back. */
export type SignInOutcome = SignInReturn | "signed-out" | "denied";

const text = (value: unknown, max: number) =>
  typeof value === "string" && value.length > 0 && value.length <= max ? value : undefined;

/** The answer in a return address, without anything a service does not send. */
export const signInAnswer = (search: Record<string, unknown>): SignInAnswer => ({
  code: text(search.code, 4096),
  state: text(search.state, 2048),
  error: text(search.error, 512),
  iss: text(search.iss, 2048),
});

// A return is handed over once: React may run an effect twice, and a second hand-off of the same
// one-time code would read as "already used".
const handed = new Map<string, Promise<SignInOutcome>>();

/**
 * Hands a service's answer to Novogent's server, which forwards it to Hermes only for a sign-in the
 * signed-in caller started.
 */
export function finishSignIn(
  client: AppRouterClient,
  connection: string,
  { code, state = "", error, iss }: SignInAnswer,
): Promise<SignInOutcome> {
  let pending = handed.get(state);
  if (!pending) {
    pending = client.connections
      .finishSignIn({
        connection,
        state,
        ...(code ? { code } : {}),
        ...(error ? { error } : {}),
        ...(iss ? { iss } : {}),
      })
      .then(({ result }): SignInOutcome => (error && result !== "expired" ? "denied" : result))
      .catch((failure: unknown): SignInOutcome =>
        failure instanceof ORPCError && failure.code === "UNAUTHORIZED" ? "signed-out" : "failed",
      );
    handed.set(state, pending);
  }
  return pending;
}

/** What each outcome says to the person. */
export const SIGN_IN_OUTCOME_KEYS = {
  received: "connections.return.received",
  expired: "connections.return.expired",
  used: "connections.return.used",
  refused: "connections.return.refused",
  failed: "connections.return.failed",
  "signed-out": "connections.return.signedOut",
  denied: "connections.return.denied",
} as const satisfies Record<SignInOutcome, string>;

/** Where the phone app takes a sign-in back from the phone's browser, which has no sign-in of its own. */
export const APP_RETURN = "novogent://connection-return/";

/**
 * The link that takes a service's answer from the phone's browser to the app. Whoever else reads it
 * can do nothing with it: the code works only with the key Hermes kept, and the server takes it only
 * from the person who started the sign-in.
 */
export function appReturnLink(connection: string, answer: SignInAnswer): string {
  const search = new URLSearchParams(
    Object.entries(answer).filter((entry): entry is [string, string] => Boolean(entry[1])),
  );
  return `${APP_RETURN}${encodeURIComponent(connection)}?${search.toString()}`;
}

/** Reads such a link, or null for any other. */
export function readAppReturn(link: string): { connection: string; answer: SignInAnswer } | null {
  if (!link.startsWith(APP_RETURN)) return null;
  const [name = "", search = ""] = link.slice(APP_RETURN.length).split("?");
  const connection = /^[a-z0-9][a-z0-9_.-]{0,63}$/.exec(name)?.[0];
  if (!connection) return null;
  const answer = signInAnswer(Object.fromEntries(new URLSearchParams(search)));
  return answer.state ? { connection, answer } : null;
}
