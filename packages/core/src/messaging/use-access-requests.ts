import type { AppRouterClient } from "@novogent/api/routers/index";
import type { AccessRequest } from "@novogent/api/schemas/messaging";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { followLive } from "../live-feed.ts";
import { RECEIPT_MS, requestKey, shownRequests, type ShownRequest } from "./requests.ts";

export interface AccessRequestsState {
  /** Newest first; a request just allowed stays a moment with `allowed` set, for its receipt. */
  requests: ShownRequest[];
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
  const [waiting, setWaiting] = useState<AccessRequest[]>([]);
  const [status, setStatus] = useState<AccessRequestsState["status"]>(enabled ? "loading" : "idle");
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
      setStatus("idle");
      setWaiting([]);
      return;
    }
    return followLive(client, (signal) => {
      if (signal.type === "requests" && signal.requests) {
        setWaiting(signal.requests);
        setStatus("ready");
      } else if (signal.type === "drop" || (signal.type === "requests" && !signal.requests)) {
        setStatus((now) => (now === "ready" ? now : "unreachable"));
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

  const requests = useMemo(
    () => (enabled ? shownRequests(waiting, receipts, hidden, botId) : []),
    [enabled, waiting, receipts, hidden, botId],
  );

  // One object while nothing changes, so a frame that shares it re-renders only on news.
  return useMemo(
    () => ({ requests, status, allow, notNow, undo }),
    [requests, status, allow, notNow, undo],
  );
}
