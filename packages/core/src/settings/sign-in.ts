import type { SignInState } from "@novogent/api/schemas/accounts";

// Signing in to a model account: Novogent shows a code the person types on the provider's own page,
// or opens the provider's sign-in page, and Hermes saves the login once the provider says yes.
// Novogent never sees the person's password.

export type SignInFlow =
  | { status: "idle" }
  | { status: "starting"; provider: string }
  | {
      status: "waiting";
      provider: string;
      session: string;
      /** The code to type on the provider's page; null when the page itself signs the person in. */
      code: string | null;
      url: string;
      expiresAt: Date;
    }
  | { status: "connected"; provider: string }
  | { status: "expired"; provider: string }
  | {
      status: "failed";
      provider: string;
      reason: "declined" | "disabled" | "unavailable" | "other";
    };

export type SignInEvent =
  | { type: "start"; provider: string }
  | { type: "started"; session: string; code: string | null; url: string; expiresAt: Date }
  | { type: "refused"; reason: "disabled" | "unavailable" | "other" }
  | { type: "polled"; state: SignInState; now: Date }
  | { type: "tick"; now: Date }
  | { type: "reset" };

export const initialSignIn: SignInFlow = { status: "idle" };

export function signInReducer(flow: SignInFlow, event: SignInEvent): SignInFlow {
  switch (event.type) {
    case "start":
      return { status: "starting", provider: event.provider };
    case "started":
      if (flow.status !== "starting") return flow;
      return {
        status: "waiting",
        provider: flow.provider,
        session: event.session,
        code: event.code,
        url: event.url,
        expiresAt: event.expiresAt,
      };
    case "refused":
      if (flow.status !== "starting") return flow;
      return { status: "failed", provider: flow.provider, reason: event.reason };
    case "polled": {
      if (flow.status !== "waiting") return flow;
      if (event.state === "pending") return timedOut(flow, event.now);
      if (event.state === "approved") return { status: "connected", provider: flow.provider };
      if (event.state === "expired" || event.state === "cancelled") {
        return { status: "expired", provider: flow.provider };
      }
      return {
        status: "failed",
        provider: flow.provider,
        reason: event.state === "denied" ? "declined" : "other",
      };
    }
    case "tick":
      return flow.status === "waiting" ? timedOut(flow, event.now) : flow;
    case "reset":
      return initialSignIn;
  }
}

function timedOut(flow: Extract<SignInFlow, { status: "waiting" }>, now: Date): SignInFlow {
  return now.getTime() >= flow.expiresAt.getTime()
    ? { status: "expired", provider: flow.provider }
    : flow;
}

/** Whole seconds until the code expires, never below zero. */
export const secondsLeft = (expiresAt: Date, now: Date) =>
  Math.max(0, Math.round((expiresAt.getTime() - now.getTime()) / 1000));

/** "4:05": minutes and seconds, the way a code's countdown reads in every language. */
export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
