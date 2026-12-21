import type { AppRouterClient } from "@novogent/api/routers/index";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";

import { initialSignIn, signInReducer, type SignInFlow } from "./sign-in";

export interface SignIn {
  flow: SignInFlow;
  /** The clock the countdown reads, ticking once a second while a code is shown. */
  now: Date;
  start: (provider: string) => void;
  /**
   * Finishes a sign-in on the provider's page with the address it sent the person back to (or the
   * code it showed), when that address could not reach the server. Resolves false when refused.
   */
  submit: (code: string) => Promise<boolean>;
  /** Stops waiting and lets Hermes forget the code. */
  cancel: () => void;
}

/** The refusal code of an oRPC error; core reads it by shape so it needs no transport import. */
const codeOf = (error: unknown) =>
  error && typeof error === "object" && "code" in error ? error.code : undefined;

const reasonOf = (error: unknown) => {
  const code = codeOf(error);
  if (code === "SIGN_IN_DISABLED") return "disabled" as const;
  if (code === "SIGN_IN_UNAVAILABLE") return "unavailable" as const;
  return "other" as const;
};

/**
 * One sign-in for any React client, with a device code or on the provider's page. Hermes holds each poll open until the sign-in
 * changes, so the loop asks again at once; leaving the screen stops it and cancels the code.
 * `onConnected` runs once the provider has said yes and Hermes has saved the login.
 */
export function useSignIn(client: AppRouterClient, home: string, onConnected: () => void): SignIn {
  const [flow, dispatch] = useReducer(signInReducer, initialSignIn);
  const [now, setNow] = useState(() => new Date());
  const run = useRef(0);
  const session = useRef<{ home: string; session: string } | null>(null);
  const connected = useRef(onConnected);
  connected.current = onConnected;

  const forget = useCallback(() => {
    run.current += 1;
    const open = session.current;
    session.current = null;
    if (open) void client.accounts.signInCancel(open).catch(() => undefined);
  }, [client]);

  useEffect(() => forget, [forget, home]);

  useEffect(() => {
    if (flow.status !== "waiting") return;
    const timer = setInterval(() => {
      const at = new Date();
      setNow(at);
      dispatch({ type: "tick", now: at });
    }, 1000);
    return () => clearInterval(timer);
  }, [flow.status]);

  const start = useCallback(
    (provider: string) => {
      forget();
      const token = run.current;
      dispatch({ type: "start", provider });
      void (async () => {
        let started;
        try {
          started = await client.accounts.signInStart({ home, provider });
        } catch (error) {
          if (run.current === token) dispatch({ type: "refused", reason: reasonOf(error) });
          return;
        }
        if (run.current !== token) {
          void client.accounts
            .signInCancel({ home, session: started.session })
            .catch(() => undefined);
          return;
        }
        session.current = { home, session: started.session };
        setNow(new Date());
        dispatch({ type: "started", ...started });
        while (run.current === token && Date.now() < started.expiresAt.getTime()) {
          let state;
          try {
            ({ state } = await client.accounts.signInPoll({
              home,
              provider,
              session: started.session,
            }));
          } catch {
            // A dropped request is not an answer: ask again after a short pause.
            await new Promise((resolve) => setTimeout(resolve, 2000));
            continue;
          }
          if (run.current !== token) return;
          dispatch({ type: "polled", state, now: new Date() });
          if (state !== "pending") {
            session.current = null;
            if (state === "approved") connected.current();
            return;
          }
        }
        if (run.current === token) dispatch({ type: "tick", now: new Date() });
      })();
    },
    [client, forget, home],
  );

  const submit = useCallback(
    async (code: string) => {
      const open = session.current;
      if (flow.status !== "waiting" || !open || open.home !== home) return false;
      const token = run.current;
      try {
        await client.accounts.signInSubmit({ ...open, provider: flow.provider, code });
        return run.current === token;
      } catch {
        return false;
      }
    },
    [client, flow, home],
  );

  const cancel = useCallback(() => {
    forget();
    dispatch({ type: "reset" });
  }, [forget]);

  return { flow, now, start, submit, cancel };
}
