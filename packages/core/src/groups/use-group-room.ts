import type { AppRouterClient } from "@novogent/api/routers/index";
import type { GroupAnswers } from "@novogent/api/schemas/groups";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { audienceChanged } from "../chat.ts";
import { messageId } from "../chat/message-id.ts";
import { isNotFound, keepLive } from "../live.ts";
import { outgoingText, type Mentionable } from "./mentions.ts";
import { initialRoomState, roomReducer, type RoomState } from "./room.ts";

export interface UseGroupRoomOptions {
  client: AppRouterClient;
  groupId: string;
}

export interface GroupRoom extends RoomState {
  /** The live event stream is open. */
  connected: boolean;
  /** The conversation could not be read. */
  historyFailed: boolean;
  loadingOlder: boolean;
  /** Returns false when no unique addressee can be chosen. The composer then keeps its draft. */
  send: (text: string, members: readonly Mentionable[]) => boolean;
  /** Sends a message that failed again. */
  retrySend: (pendingId: string) => Promise<void>;
  /** Takes a failed message back; returns its text for the composer. */
  withdraw: (pendingId: string) => string;
  stop: () => Promise<void>;
  continueRound: (discussion: string) => Promise<void>;
  approve: (approvalId: string, choice: "once" | "deny") => Promise<void>;
  retryTurn: (retryId: string) => Promise<void>;
  rename: (name: string) => Promise<void>;
  setup: (input: { answers: GroupAnswers; lead: string | null; purpose: string }) => Promise<void>;
  remove: () => Promise<void>;
  loadOlder: () => Promise<void>;
  retryHistory: () => void;
}

/**
 * One group chat for any React client: its conversation, the live stream with reconnect, each
 * member's turn as it happens, optimistic sends, and every action on the group. The oRPC client is
 * passed in so each platform brings its own transport.
 */
export function useGroupRoom({ client, groupId }: UseGroupRoomOptions): GroupRoom {
  const [state, dispatch] = useReducer(roomReducer, initialRoomState);
  const [connected, setConnected] = useState(false);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [historyTry, setHistoryTry] = useState(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  /** What each failed message carried out, so a retry sends the very same message. */
  const outbox = useRef(new Map<string, { id: string; text: string }>());

  const loadLatest = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const page = await client.groups.history({ groupId }, { signal });
        if (signal?.aborted) return;
        setHistoryFailed(false);
        dispatch({ type: "history", page });
      } catch (error) {
        if (signal?.aborted) return;
        if (isNotFound(error)) dispatch({ type: "event", event: { type: "gone" }, at: Date.now() });
        else setHistoryFailed(true);
        throw error;
      }
    },
    [client, groupId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void keepLive(
      controller.signal,
      async ({ signal, opened }) => {
        try {
          const stream = await client.groups.events({ groupId }, { signal });
          setConnected(true);
          opened();
          // Read after subscribing, so nothing falls between the page and the first live event.
          await loadLatest(signal).catch(() => undefined);
          for await (const event of stream) {
            dispatch({ type: "event", event, at: Date.now() });
            if (event.type === "gone") break;
          }
        } catch (error) {
          if (isNotFound(error))
            dispatch({ type: "event", event: { type: "gone" }, at: Date.now() });
          throw error;
        }
      },
      {
        done: () => stateRef.current.gone,
        dropped: async () => {
          setConnected(false);
          if (!stateRef.current.loaded) await loadLatest(controller.signal).catch(() => undefined);
        },
      },
    );
    return () => {
      controller.abort();
      setConnected(false);
    };
  }, [client, groupId, loadLatest, historyTry]);

  const deliver = useCallback(
    async (pendingId: string, out: { id: string; text: string }) => {
      try {
        const audience = stateRef.current.group?.audience?.revision;
        const { seq } = await client.groups.send({
          groupId,
          id: out.id,
          text: out.text,
          ...(audience === undefined ? {} : { audience }),
        });
        outbox.current.delete(pendingId);
        dispatch({ type: "accepted", id: pendingId, seq });
      } catch (error) {
        outbox.current.set(pendingId, out);
        const changed = audienceChanged(error);
        dispatch({
          type: "sendFailed",
          id: pendingId,
          ...(changed ? { audienceChanged: true as const } : {}),
        });
        // The person sees who reads it now before they send it again.
        if (changed) await loadLatest().catch(() => undefined);
      }
    },
    [client, groupId, loadLatest],
  );

  const send = useCallback(
    (text: string, members: readonly Mentionable[]) => {
      const trimmed = text.trim();
      if (!trimmed) return false;
      const words = outgoingText(trimmed, members);
      if (words === null) return false;
      const out = { id: messageId(), text: words };
      dispatch({ type: "sent", id: out.id, text: trimmed, at: Date.now() });
      void deliver(out.id, out);
      return true;
    },
    [deliver],
  );

  const retrySend = useCallback(
    async (pendingId: string) => {
      const out = outbox.current.get(pendingId);
      if (!out) return;
      const shown =
        stateRef.current.pending.find((each) => each.id === pendingId)?.text ?? out.text;
      dispatch({ type: "withdraw", id: pendingId });
      dispatch({ type: "sent", id: pendingId, text: shown, at: Date.now() });
      await deliver(pendingId, out);
    },
    [deliver],
  );

  const withdraw = useCallback((pendingId: string) => {
    const text = stateRef.current.pending.find((each) => each.id === pendingId)?.text ?? "";
    outbox.current.delete(pendingId);
    dispatch({ type: "withdraw", id: pendingId });
    return text;
  }, []);

  const stop = useCallback(async () => {
    dispatch({ type: "stopping" });
    await client.groups.stop({ groupId });
  }, [client, groupId]);

  const actions = useMemo(
    () => ({
      continueRound: async (discussion: string) => {
        await client.groups.continue({ groupId, discussion });
      },
      approve: async (approvalId: string, choice: "once" | "deny") => {
        await client.groups.approve({ groupId, approvalId, choice });
      },
      retryTurn: async (retryId: string) => {
        await client.groups.retry({ groupId, retryId });
      },
      rename: async (name: string) => {
        await client.groups.rename({ groupId, name });
      },
      setup: async (input: { answers: GroupAnswers; lead: string | null; purpose: string }) => {
        await client.groups.setup({ groupId, ...input });
      },
      remove: async () => {
        await client.groups.remove({ groupId });
      },
    }),
    [client, groupId],
  );

  const loadOlder = useCallback(async () => {
    const before = stateRef.current.before;
    if (before === null) return;
    setLoadingOlder(true);
    try {
      const page = await client.groups.history({ groupId, before });
      dispatch({ type: "older", page });
    } finally {
      setLoadingOlder(false);
    }
  }, [client, groupId]);

  const retryHistory = useCallback(() => {
    setHistoryFailed(false);
    setHistoryTry((n) => n + 1);
  }, []);

  return {
    ...state,
    connected,
    historyFailed,
    loadingOlder,
    send,
    retrySend,
    withdraw,
    stop,
    ...actions,
    loadOlder,
    retryHistory,
  };
}
