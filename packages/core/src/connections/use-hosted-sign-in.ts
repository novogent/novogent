import type { AppRouterClient } from "@novogent/api/routers/index";
import type { HostedConnectResult, HostedRefusal } from "@novogent/api/schemas/hosted-apps";
import { useCallback, useEffect, useRef, useState } from "react";

import type { SignInWindow } from "./use-connect";

/** A sign-in Hermes holds; `accountId` lets its end be read after Hermes let it go. */
interface OpenSignIn {
  operationId: string;
  accountId: string | null;
}

/** How signing in to an everyday app goes. */
export type HostedAttempt =
  | { phase: "starting" }
  /** The sign-in is open elsewhere; `url` is null while Hermes still asks for it. */
  | { phase: "waiting"; open: OpenSignIn; url: string | null }
  /** The browser would not open the sign-in: it takes one more tap. */
  | { phase: "blocked"; open: OpenSignIn; url: string }
  /** Nothing shows how it went. It can only be checked again, so nobody signs in twice for it. */
  | { phase: "unknown"; open: OpenSignIn; checking: boolean }
  | { phase: "connected" }
  | { phase: "cancelled" }
  | { phase: "failed" }
  | { phase: "refused"; reason: HostedRefusal };

const POLL_MS = 2000;
// Hermes ends such a sign-in after 600 s; a little longer covers the trip.
const GIVE_UP_MS = 11 * 60_000;

/**
 * Signing in to one app Hermes connects through its maker. The service sends the browser back to
 * Hermes's own page, never to Novogent, so the end is read by asking.
 */
export function useHostedSignIn({
  client,
  botId,
  app,
  onChange,
}: {
  client: AppRouterClient;
  botId: string;
  app: string;
  /** Runs after a sign-in ended, for the caller to read the accounts again. */
  onChange: () => void;
}) {
  const [attempt, setAttempt] = useState<HostedAttempt | null>(null);
  const changed = useRef(onChange);
  changed.current = onChange;
  // Every new attempt, and leaving the page, ends the watch before it.
  const turn = useRef(0);
  useEffect(
    () => () => {
      turn.current += 1;
    },
    [],
  );

  const follow = useCallback(
    async (mine: number, first: HostedConnectResult, window: SignInWindow | null) => {
      const until = Date.now() + GIVE_UP_MS;
      const isMine = () => turn.current === mine;
      let result: HostedConnectResult | null = first;
      let shown: "no" | "yes" | "blocked" = window ? "no" : "yes";
      let accountId: string | null = null;
      let open: OpenSignIn | null = null;
      for (;;) {
        if (!isMine()) {
          if (shown === "no") window?.close();
          return;
        }
        if (result && result.state !== "waiting") break;
        if (result) {
          const { url } = result;
          accountId = result.accountId ?? accountId;
          open = { operationId: result.operationId, accountId };
          if (url && shown === "no") {
            shown = window?.show(url) ? "yes" : "blocked";
            setAttempt({ phase: shown === "yes" ? "waiting" : "blocked", open, url });
          } else {
            const now = open;
            // A sign-in the person opened by hand meanwhile stays open.
            setAttempt((held) =>
              url && held?.phase === "blocked"
                ? { phase: "blocked", open: now, url }
                : { phase: "waiting", open: now, url },
            );
          }
        }
        if (Date.now() > until) break;
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        if (!open) return;
        if (!isMine()) continue;
        result = await client.connections.appSignIn({ botId, app, ...open }).catch(() => null);
      }
      if (shown === "no") window?.close();
      if (!result || result.state === "waiting" || result.state === "unknown") {
        setAttempt(open ? { phase: "unknown", open, checking: false } : { phase: "failed" });
      } else if (result.state === "refused") {
        setAttempt({ phase: "refused", reason: result.reason });
      } else {
        setAttempt({ phase: result.state });
      }
      changed.current();
    },
    [app, botId, client],
  );

  /** Starts a sign-in in `window`: of a further account called `name`, or of `accountId` again. */
  const start = useCallback(
    async (window: SignInWindow, which: { name?: string; accountId?: string } = {}) => {
      const mine = ++turn.current;
      setAttempt({ phase: "starting" });
      const first = await client.connections
        .connectApp({ botId, app, ...which })
        .catch((): HostedConnectResult => ({ state: "failed" }));
      await follow(mine, first, window);
    },
    [app, botId, client, follow],
  );

  /** Reads an unknown sign-in once more, and follows it on when it still waits. */
  const check = useCallback(async () => {
    if (attempt?.phase !== "unknown") return;
    const { open } = attempt;
    const mine = ++turn.current;
    setAttempt({ phase: "unknown", open, checking: true });
    const result = await client.connections
      .appSignIn({ botId, app, ...open })
      .catch(() => ({ state: "unknown" as const }));
    if (turn.current !== mine) return;
    if (result.state === "unknown") {
      setAttempt({ phase: "unknown", open, checking: false });
      changed.current();
      return;
    }
    await follow(mine, result, null);
  }, [app, attempt, botId, client, follow]);

  /** Opens the sign-in again, from a tap of its own. */
  const reopen = useCallback(
    (window: SignInWindow) => {
      if ((attempt?.phase !== "waiting" && attempt?.phase !== "blocked") || !attempt.url) {
        window.close();
        return;
      }
      if (window.show(attempt.url)) setAttempt({ ...attempt, phase: "waiting" });
    },
    [attempt],
  );

  const cancel = useCallback(async () => {
    if (attempt?.phase !== "waiting" && attempt?.phase !== "blocked") return;
    const { operationId } = attempt.open;
    turn.current += 1;
    setAttempt({ phase: "cancelled" });
    await client.connections.cancelAppSignIn({ botId, app, operationId }).catch(() => undefined);
    changed.current();
  }, [app, attempt, botId, client]);

  /** Forgets how an attempt went once the person has seen it. */
  const clear = useCallback(() => {
    turn.current += 1;
    setAttempt(null);
  }, []);

  return { attempt, start, check, reopen, cancel, clear };
}
