import type { AppRouterClient } from "@novogent/api/routers/index";
import type { AccessRequest } from "@novogent/api/schemas/messaging";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { followLive, type LiveSignal } from "../live-feed.ts";
import { RECEIPT_MS, requestKey, shownRequests, type ShownRequest } from "./requests.ts";

type Snapshot = Extract<LiveSignal, { type: "requests" }>["requests"];

export interface AccessRequestsState {
  /** Newest first; a request just allowed stays a moment with `allowed` set, for its receipt. */
  requests: ShownRequest[];
  /** Bots whose waiting lists could not be read, limited to this view. */
  offline: string[];
  status: "idle" | "loading" | "ready" | "unreachable";
  /** Lets them in. `gone` when the request ran out before the tap; throws when Hermes failed. */
  allow: (request: AccessRequest) => Promise<"allowed" | "gone">;
  /** Puts the request aside for everyone until Hermes lets it go. */
  notNow: (request: AccessRequest) => void;
  /** Takes an Allow back while its receipt shows: the person can no longer message the Bot. */
  undo: (request: AccessRequest) => Promise<void>;
}

/**
 * People waiting to message a Bot from Telegram or WhatsApp, for any React client: the server's
 * live list with reconnect, Allow with a short receipt, and Not now. `botId` narrows it to one
 * Bot; `enabled` is false for anyone who may not decide (only the superadmin may).
 */
export function useAccessRequests({
  client,
  enabled = true,
  botId,
}: {
  client: AppRouterClient;
  enabled?: boolean;
  botId?: string;
}): AccessRequestsState {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [receipts, setReceipts] = useState<AccessRequest[]>([]);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      setSnapshot(undefined);
      return;
    }
    // A follower joining a dropped feed hears the drop before its last cached list.
    let dropped = false;
    return followLive(client, (signal, replayed) => {
      if (signal.type === "drop") {
        dropped = true;
        setSnapshot(null);
      } else if (signal.type === "requests" && !(dropped && replayed)) {
        setSnapshot(signal.requests);
      }
    });
  }, [client, enabled]);

  const hide = useCallback((request: AccessRequest) => {
    setHidden((now) => new Set(now).add(requestKey(request)));
  }, []);

  const allow = useCallback(
    async (request: AccessRequest) => {
      const { ok } = await client.messaging.allow({
        botId: request.botId,
        platform: request.platform,
        requestId: request.requestId,
      });
      hide(request);
      if (!ok) return "gone" as const;
      if (alive.current) setReceipts((now) => [...now, request]);
      setTimeout(() => {
        if (!alive.current) return;
        setReceipts((now) => now.filter((shown) => requestKey(shown) !== requestKey(request)));
      }, RECEIPT_MS);
      return "allowed" as const;
    },
    [client, hide],
  );

  const notNow = useCallback(
    (request: AccessRequest) => {
      hide(request);
      void client.messaging
        .dismiss({ botId: request.botId, platform: request.platform, requestId: request.requestId })
        .catch(() => undefined);
    },
    [client, hide],
  );

  const undo = useCallback(
    async (request: AccessRequest) => {
      await client.messaging.revoke({
        botId: request.botId,
        platform: request.platform,
        userId: request.userId,
      });
      if (alive.current)
        setReceipts((now) => now.filter((shown) => requestKey(shown) !== requestKey(request)));
    },
    [client],
  );

  const offline = useMemo(() => {
    if (!enabled || !snapshot) return [];
    return botId === undefined ? snapshot.offline : snapshot.offline.filter((id) => id === botId);
  }, [enabled, snapshot, botId]);
  let status: AccessRequestsState["status"] = "ready";
  if (!enabled) status = "idle";
  else if (snapshot === undefined) status = "loading";
  else if (snapshot === null || (botId !== undefined && offline.length > 0)) status = "unreachable";

  const requests = useMemo(
    () => (enabled ? shownRequests(snapshot?.requests ?? [], receipts, hidden, botId) : []),
    [enabled, snapshot, receipts, hidden, botId],
  );

  // One object while nothing changes, so a frame that shares it re-renders only on news.
  return useMemo(
    () => ({ requests, offline, status, allow, notNow, undo }),
    [requests, offline, status, allow, notNow, undo],
  );
}
