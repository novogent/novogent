import type { AppRouterClient } from "@novogent/api/routers/index";
import type { SignInFailure } from "@novogent/api/schemas/apps";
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

export type AppConnection =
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
 * Connecting apps to one Bot: adds an app, opens its sign-in and follows it until Hermes has the
 * app's keys. One state per app, so several connect at once. `onChange` runs after every settled
 * change, for the caller to reload its lists.
 */
export function useAppConnect(options: {
  client: AppRouterClient;
  botId: string;
  /** The web origin the sign-in returns to (the page's own origin on the web). */
  returnOrigin: string;
  onChange?: () => void;
}) {
  const { client, botId, returnOrigin } = options;
  const onChange = useRef(options.onChange);
  onChange.current = options.onChange;
  const [connections, setConnections] = useState<Record<string, AppConnection>>({});
  const alive = useRef(true);
  const watching = useRef(new Map<string, string>());

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const set = useCallback((app: string, next: AppConnection | null) => {
    if (!alive.current) return;
    setConnections((all) => {
      const copy = { ...all };
      if (next) copy[app] = next;
      else delete copy[app];
      return copy;
    });
  }, []);

  const watch = useCallback(
    async (app: string, signInId: string) => {
      watching.current.set(app, signInId);
      const until = Date.now() + GIVE_UP_MS;
      while (Date.now() < until) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        if (!alive.current || watching.current.get(app) !== signInId) return;
        const status = await client.apps.signIn({ botId, signInId }).catch(() => null);
        if (!status || status.state === "waiting") continue;
        watching.current.delete(app);
        set(
          app,
          status.state === "connected"
            ? { phase: "connected" }
            : { phase: "failed", reason: status.reason },
        );
        onChange.current?.();
        return;
      }
      watching.current.delete(app);
      await client.apps.cancelSignIn({ botId, signInId }).catch(() => undefined);
      set(app, { phase: "failed", reason: "expired" });
      onChange.current?.();
    },
    [botId, client, set],
  );

  const settle = useCallback(
    (
      app: string,
      result:
        | { state: "signing-in"; signInId: string; url: string }
        | { state: "connected" }
        | { state: "failed"; reason: SignInFailure },
      window: SignInWindow | null,
    ) => {
      if (result.state === "signing-in") {
        const shown = window ? window.show(result.url) : false;
        set(app, {
          phase: shown ? "signing-in" : "blocked",
          url: result.url,
          signInId: result.signInId,
        });
        void watch(app, result.signInId);
        return;
      }
      window?.close();
      set(
        app,
        result.state === "connected"
          ? { phase: "connected" }
          : { phase: "failed", reason: result.reason },
      );
      onChange.current?.();
    },
    [set, watch],
  );

  /** Adds an offered `app` (or signs it in again), in `window` when it signs in. */
  const connect = useCallback(
    async (app: string, window: SignInWindow | null) => {
      set(app, { phase: "adding" });
      try {
        const result = await client.apps.connect({ botId, app, returnOrigin });
        settle(app, result, window);
      } catch {
        window?.close();
        set(app, { phase: "failed", reason: "failed" });
        onChange.current?.();
      }
    },
    [botId, client, returnOrigin, set, settle],
  );

  /** Adds an app by its address; answers false when the Bot already has one of that name. */
  const addByAddress = useCallback(
    async (
      input: { name: string; url: string; signIn: "none" | "key" | "browser"; key?: string },
      window: SignInWindow | null,
    ): Promise<boolean> => {
      set(input.name, { phase: "adding" });
      try {
        const result = await client.apps.addByAddress({ botId, returnOrigin, ...input });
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
    (app: string, window: SignInWindow) => {
      const current = connections[app];
      if (!current || (current.phase !== "blocked" && current.phase !== "signing-in")) return;
      if (window.show(current.url)) set(app, { ...current, phase: "signing-in" });
    },
    [connections, set],
  );

  /** Stops a sign-in in progress; an app added only for it is taken away again. */
  const cancel = useCallback(
    async (app: string) => {
      const current = connections[app];
      watching.current.delete(app);
      set(app, null);
      if (current && (current.phase === "signing-in" || current.phase === "blocked")) {
        await client.apps
          .cancelSignIn({ botId, signInId: current.signInId })
          .catch(() => undefined);
      }
      onChange.current?.();
    },
    [botId, client, connections, set],
  );

  /** Forgets how a connection went once the person has seen it. */
  const clear = useCallback((app: string) => set(app, null), [set]);

  return { connections, connect, addByAddress, reopen, cancel, clear };
}
