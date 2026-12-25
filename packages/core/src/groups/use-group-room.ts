import type { AppRouterClient } from "@novogent/api/routers/index";
import type { GroupAnswers, GroupFile, GroupHold } from "@novogent/api/schemas/groups";
import type { Nameable } from "@novogent/api/schemas/named-people";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { audienceChanged } from "../chat.ts";
import { messageId } from "../chat/message-id.ts";
import { isNotFound, keepLive } from "../live.ts";
import { outgoingText, type Mentionable } from "./mentions.ts";
import { initialRoomState, roomReducer, type PendingGroupFile, type RoomState } from "./room.ts";

export interface UseGroupRoomOptions {
  client: AppRouterClient;
  groupId: string;
}

/** A picked file, read and sent with its message. */
export interface GroupUpload {
  file: Parameters<AppRouterClient["groups"]["attach"]>[0]["file"];
  /** An address of the picture on this device. */
  preview?: string;
}

interface Outgoing {
  id: string;
  text: string;
  /** Each with an id of its own, so sending again uploads the same file. */
  files: (GroupUpload & { id: string })[];
}

export interface GroupRoom extends RoomState {
  /** The live event stream is open. */
  connected: boolean;
  /** The conversation could not be read. */
  historyFailed: boolean;
  loadingOlder: boolean;
  /** Returns false when no unique addressee can be chosen. The composer then keeps its draft. */
  send: (
    text: string,
    members: readonly Mentionable[],
    files?: readonly GroupUpload[],
    /** Those the text may name beside the Bots. */
    people?: readonly Nameable[],
  ) => boolean;
  /** Stops one Bot's turn, leaves out its next one, or keeps it quiet until somebody names it. */
  hold: (botId: string, hold: GroupHold) => Promise<void>;
  release: (botId: string, hold: "skip" | "quiet") => Promise<void>;
  /** Says a message into the turn a Bot runs; refused with `TURN_MOVED` when it no longer runs. */
  tellBot: (botId: string, text: string) => Promise<void>;
  /** Sends a message that failed again. */
  retrySend: (pendingId: string) => Promise<void>;
  /** Takes a failed message back; returns what it held for the composer. */
  withdraw: (pendingId: string) => { text: string; files: GroupUpload[] };
  setBots: (botIds: string[]) => Promise<void>;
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

const shownFiles = (out: Outgoing): PendingGroupFile[] =>
  out.files.map(({ file, preview }) => ({
    name: file.name,
    size: file.size,
    ...(preview ? { preview } : {}),
  }));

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
  const outbox = useRef(new Map<string, Outgoing>());

  const loadLatest = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const page = await client.groups.history({ groupId }, { signal });
        if (signal?.aborted) return;
        setHistoryFailed(false);
        dispatch({ type: "history", page });
        return page;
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
    async (pendingId: string, out: Outgoing) => {
      try {
        // The readers seen when it was sent, not whoever they are once the files are up. A message
        // written before the group has loaded waits until its readers are known.
        const group = stateRef.current.group ?? (await loadLatest())?.group;
        const audience = group?.audience?.revision;
        const files: GroupFile[] = [];
        for (const { id, file } of out.files)
          files.push(await client.groups.attach({ groupId, id, file }));
        const { id: itemId } = await client.groups.send({
          groupId,
          id: out.id,
          text: out.text,
          files,
          ...(audience === undefined ? {} : { audience }),
        });
        outbox.current.delete(pendingId);
        dispatch({ type: "accepted", id: pendingId, itemId });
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
    (
      text: string,
      members: readonly Mentionable[],
      uploads: readonly GroupUpload[] = [],
      people: readonly Nameable[] = [],
    ) => {
      const trimmed = text.trim();
      if (!trimmed && uploads.length === 0) return false;
      const words = trimmed ? outgoingText(trimmed, members, people) : "";
      if (words === null) return false;
      const files = uploads.map((upload) => ({ ...upload, id: messageId() }));
      const out = { id: messageId(), text: words, files };
      dispatch({ type: "sent", id: out.id, text: trimmed, files: shownFiles(out), at: Date.now() });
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
      dispatch({
        type: "sent",
        id: pendingId,
        text: shown,
        files: shownFiles(out),
        at: Date.now(),
      });
      await deliver(pendingId, out);
    },
    [deliver],
  );

  const withdraw = useCallback((pendingId: string) => {
    const text = stateRef.current.pending.find((each) => each.id === pendingId)?.text ?? "";
    const files = outbox.current.get(pendingId)?.files.map(({ id: _id, ...file }) => file) ?? [];
    outbox.current.delete(pendingId);
    dispatch({ type: "withdraw", id: pendingId });
    return { text, files };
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
      hold: async (botId: string, hold: GroupHold) => {
        await client.groups.hold({ groupId, botId, hold });
      },
      release: async (botId: string, hold: "skip" | "quiet") => {
        await client.groups.release({ groupId, botId, hold });
      },
      tellBot: async (botId: string, text: string) => {
        const audience = stateRef.current.group?.audience?.revision;
        await client.groups.tell({
          groupId,
          botId,
          id: messageId(),
          text,
          ...(audience === undefined ? {} : { audience }),
        });
      },
      rename: async (name: string) => {
        await client.groups.rename({ groupId, name });
      },
      setBots: async (botIds: string[]) => {
        await client.groups.setBots({ groupId, botIds });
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
