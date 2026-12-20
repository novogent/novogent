import type { AppRouterClient } from "@novogent/api/routers/index";
import type { SignInFailure } from "@novogent/api/schemas/connections";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Where a sign-in page opens. The web opens an empty tab inside the tap (browsers block one opened
 * later) and moves it to the address; native opens the system browser.
 */
export interface SignInWindow {
  /** Shows `url`; false when the platform refused to open it. */
  show(url: string): boolean;
  close(): void;
}

/** How connecting one connection to the Bot goes, from adding it to its sign-in's end. */
export type ConnectionAttempt =
  | { phase: "adding" }
  /** The sign-in is open elsewhere; `url` reopens it. */
  | { phase: "signing-in"; url: string; signInId: string }
  /** The browser would not open the sign-in: it takes one more tap. */
  | { phase: "blocked"; url: string; signInId: string }
  | { phase: "connected" }
  | { phase: "failed"; reason: SignInFailure };

const POLL_MS = 1500;
// Hermes gives up on a dashboard sign-in's callback after 300 s; a little longer covers the trip.
const GIVE_UP_MS = 6 * 60_000;

/**
 * Connecting services to one Bot: adds a connection, opens its sign-in and follows it until Hermes
 * has the connection's keys. One attempt per connection, so several connect at once. `onChange`
 * runs after every settled change, for the caller to reload its lists.
 */
export function useConnect(options: {
  client: AppRouterClient;
  botId: string;
  /** The web origin the sign-in returns to (the page's own origin on the web). */
  returnOrigin: string;
  onChange?: () => void;
}) {
  const { client, botId, returnOrigin } = options;
  const onChange = useRef(options.onChange);
  onChange.current = options.onChange;
  const [attempts, setAttempts] = useState<Record<string, ConnectionAttempt>>({});
  const alive = useRef(true);
  const watching = useRef(new Map<string, string>());

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const set = useCallback((connection: string, next: ConnectionAttempt | null) => {
    if (!alive.current) return;
    setAttempts((all) => {
      const copy = { ...all };
      if (next) copy[connection] = next;
      else delete copy[connection];
      return copy;
    });
  }, []);

  const watch = useCallback(
    async (connection: string, signInId: string) => {
      watching.current.set(connection, signInId);
      const until = Date.now() + GIVE_UP_MS;
      while (Date.now() < until) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        if (!alive.current || watching.current.get(connection) !== signInId) return;
        const status = await client.connections.signIn({ botId, signInId }).catch(() => null);
        if (!status || status.state === "waiting") continue;
        watching.current.delete(connection);
        set(
          connection,
          status.state === "connected"
            ? { phase: "connected" }
            : { phase: "failed", reason: status.reason },
        );
        onChange.current?.();
        return;
      }
      watching.current.delete(connection);
      await client.connections.cancelSignIn({ botId, signInId }).catch(() => undefined);
      set(connection, { phase: "failed", reason: "expired" });
      onChange.current?.();
    },
    [botId, client, set],
  );

  const settle = useCallback(
    (
      connection: string,
      result:
        | { state: "signing-in"; signInId: string; url: string }
        | { state: "connected" }
        | { state: "failed"; reason: SignInFailure },
      window: SignInWindow | null,
    ) => {
      if (result.state === "signing-in") {
        const shown = window ? window.show(result.url) : false;
        set(connection, {
          phase: shown ? "signing-in" : "blocked",
          url: result.url,
          signInId: result.signInId,
        });
        void watch(connection, result.signInId);
        return;
      }
      window?.close();
      set(
        connection,
        result.state === "connected"
          ? { phase: "connected" }
          : { phase: "failed", reason: result.reason },
      );
      onChange.current?.();
    },
    [set, watch],
  );

  /** Adds an offered `connection` (or signs it in again), in `window` when it signs in. */
  const connect = useCallback(
    async (connection: string, window: SignInWindow | null) => {
      set(connection, { phase: "adding" });
      try {
        const result = await client.connections.connect({ botId, connection, returnOrigin });
        settle(connection, result, window);
      } catch {
        window?.close();
        set(connection, { phase: "failed", reason: "failed" });
        onChange.current?.();
      }
    },
    [botId, client, returnOrigin, set, settle],
  );

  /** Adds a connection by its address; answers false when the Bot already has one of that name. */
  const addByAddress = useCallback(
    async (
      input: { name: string; url: string; signIn: "none" | "key" | "browser"; key?: string },
      window: SignInWindow | null,
    ): Promise<boolean> => {
      set(input.name, { phase: "adding" });
      try {
        const result = await client.connections.addByAddress({ botId, returnOrigin, ...input });
        if (result.state === "taken") {
          window?.close();
          set(input.name, null);
          return false;
        }
        settle(input.name, result, window);
        return true;
      } catch {
        window?.close();
        set(input.name, { phase: "failed", reason: "failed" });
        return true;
      }
    },
    [botId, client, returnOrigin, set, settle],
  );

  /** Reopens a sign-in the browser blocked, from a tap of its own. */
  const reopen = useCallback(
    (connection: string, window: SignInWindow) => {
      const current = attempts[connection];
      if (!current || (current.phase !== "blocked" && current.phase !== "signing-in")) return;
      if (window.show(current.url)) set(connection, { ...current, phase: "signing-in" });
    },
    [attempts, set],
  );

  /** Stops a sign-in in progress; a connection added only for it is taken away again. */
  const cancel = useCallback(
    async (connection: string) => {
      const current = attempts[connection];
      watching.current.delete(connection);
      set(connection, null);
      if (current && (current.phase === "signing-in" || current.phase === "blocked")) {
        await client.connections
          .cancelSignIn({ botId, signInId: current.signInId })
          .catch(() => undefined);
      }
      onChange.current?.();
    },
    [attempts, botId, client, set],
  );

  /** Forgets how an attempt went once the person has seen it. */
  const clear = useCallback((connection: string) => set(connection, null), [set]);

  return { attempts, connect, addByAddress, reopen, cancel, clear };
}
