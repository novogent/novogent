import type { AppRouterClient } from "@novogent/api/routers/index";
import type { BusyInput } from "@novogent/api/schemas/bots";
import type { SentFrom } from "@novogent/api/schemas/devices";
import type {
  Ask,
  AskAnswer,
  ChatEvent,
  CommandResult,
  ControlTarget,
  HistoryItem,
  Upload,
} from "@novogent/api/schemas/chat";
import {
  splitNoteQuote,
  type LookoutAnswer,
  type LookoutDepth,
} from "@novogent/api/schemas/lookout";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";

import {
  chatReducer,
  initialChatState,
  audienceChanged,
  notKeptApart,
  onOtherComputer,
  notTakenSend,
  rowReactions,
  type ChatAction,
  type ChatState,
  type LocalAttachment,
  type PendingMessage,
  type Receipt,
} from "../chat";
import { messageId, retryMessage, type OutgoingMessage } from "../chat/message-id.ts";
import { bySomeoneElse, type Reader } from "../chat/timeline";
import { sendStopOf } from "../company/budget";
import { isNotFound, isRefused, keepLive } from "../live";

/** How long live events gather before the chat takes them together. */
const LIVE_BATCH_MS = 80;

/**
 * What names the computer a message leaves from, for exactly this Bot and conversation: the desktop
 * app answers it once for each press. It never rejects and never takes long.
 */
export type MarkMessage = (place: {
  botId: string;
  topic: string | null;
}) => Promise<{ from?: SentFrom }>;

/** The chat is gone, or this person may no longer read it: nothing of it stays on the screen. */
const isClosed = (error: unknown) => isNotFound(error) || isRefused(error);

export interface UseBotChatOptions {
  client: AppRouterClient;
  botId: string;
  /** One of the Bot's topics; the Bot Chat when absent or null. */
  topic?: string | null;
  /** Rows per history page. */
  pageSize?: number;
  /** Called for every live event, after the state took it (a sound, a toast, a vibration). */
  onEvent?: (event: ChatEvent) => void;
  /**
   * The person using the chat. A message sent while the Bot asks another person a question waits
   * for its turn instead of taking the question's place.
   */
  reader?: Reader | null;
  /** The `revision` of the people who read a shared topic, as shown to the person. */
  audience?: string | null;
  /** Reads that `revision` for a message sent before the client knows it. */
  readAudience?: () => Promise<string | null>;
  /** Called when a message was held because other people read the topic now. */
  onAudienceChanged?: () => void;
  /** Asked as a message leaves, in a client that lets a Bot work on this computer. */
  sentFrom?: MarkMessage;
}

/** A file staged with `upload`, with what the device shows for it until the history does. */
export interface StagedFile {
  upload: Upload;
  local: LocalAttachment;
  /** The file as the device picked it; a message sent later goes with the file, not its staging. */
  file?: { name: string; size: number; type: string };
}

/** What a send carries for its staged files: pictures by path, other files by their reference. */
export function stagedInput(files: StagedFile[]): {
  images?: { path: string; mime: string }[];
  files?: string[];
} {
  const images = files.flatMap((file) =>
    file.upload.kind === "image" ? [{ path: file.upload.path, mime: file.upload.mime }] : [],
  );
  const refs = files.flatMap((file) => (file.upload.ref ? [file.upload.ref] : []));
  return { ...(images.length ? { images } : {}), ...(refs.length ? { files: refs } : {}) };
}

/** How a message goes: see `BotChat.send`. */
export interface SendOptions {
  how?: BusyInput;
  /** The lookout note, by id, whose quote the message opens with. */
  note?: string;
}

export interface BotChat extends ChatState {
  /** The `revision` of the people a message goes to; null in a chat only the person reads. */
  audience: string | null;
  /** The live event stream is open. */
  connected: boolean;
  /** The history could not be read (the Bot Chat cannot be opened right now). */
  historyFailed: boolean;
  /** The Bot, or the topic, no longer exists; the chat stopped asking for it. */
  gone: boolean;
  /** True while an older page is being read. */
  loadingOlder: boolean;
  /**
   * `how`: what the message does while a reply is written; without it, the Bot's own choice.
   * `note`: the lookout note whose quote the text opens with, which the Bot reads as background.
   */
  send: (text: string, files?: StagedFile[], options?: SendOptions) => Promise<void>;
  /** Opens the lookout note to the explanation it came with. */
  openNote: () => void;
  /** Rewrites the lookout note's explanation at `depth`; false when none came. */
  explainNote: (depth: LookoutDepth) => Promise<boolean>;
  /** Answers the lookout note; it stops showing. */
  answerNote: (answer: LookoutAnswer) => Promise<void>;
  /** Sends a message that failed again. */
  retry: (pendingId: string) => Promise<void>;
  /**
   * Takes a failed or queued message back; returns its text, for the composer, or null when a
   * queued one already began its turn and stays.
   */
  withdraw: (pendingId: string) => Promise<string | null>;
  /**
   * Edits a queued message of the person, which then waits at the back of the queue; false when it
   * already began its turn and stays as it was.
   */
  editQueued: (pendingId: string, text: string) => Promise<boolean>;
  /** Sends a queued message of the person into the reply being written; false when it already began. */
  sendQueuedNow: (pendingId: string) => Promise<boolean>;
  upload: (file: File) => Promise<Upload>;
  /** Edits one of the person's stored messages and runs the conversation again from there. */
  resend: (rowId: number, text: string) => Promise<void>;
  stop: () => Promise<void>;
  respond: (ask: Ask, answer: AskAnswer, receipt: Receipt) => Promise<boolean>;
  aside: (question: string) => Promise<void>;
  /**
   * Asks the Bot to do something in the background, with the files staged for it; it shows among
   * the asides until dismissed.
   */
  background: (request: string, files?: StagedFile[]) => Promise<void>;
  /** Runs a Hermes slash command; a command whose output is to be shown lands among the asides. */
  command: (name: string, arg: string) => Promise<CommandResult>;
  /** Closes an aside; a background request's card closes on every app following the chat. */
  dismissAside: (id: string) => void;
  /** Puts the person's reaction on a message; null takes it off. */
  react: (reaction: string | null, rowId?: number) => Promise<void>;
  stopHelper: (helperId: string) => Promise<void>;
  /** Pauses, resumes or clears the goal, or pauses, resumes or stops the loop. */
  control: (target: ControlTarget, action: "pause" | "resume" | "clear") => Promise<void>;
  /** Switches "ask first" for this chat only. */
  setAskFirst: (on: boolean) => Promise<void>;
  loadOlder: () => Promise<void>;
  /** Reads every older page (for find), at most `maxPages` of them. */
  loadAll: (maxPages?: number) => Promise<void>;
  /**
   * Loads the stored row `rowId`: the newest page for a row newer than the loaded ones, else older
   * pages, at most `maxPages` of them. Resolves false when the chat's start came first.
   */
  loadTo: (rowId: number, maxPages?: number) => Promise<boolean>;
  retryHistory: () => void;
  dismissNotice: (key: string) => void;
}

/**
 * One Bot's chat for any React client (web, mobile, desktop): history pages, the live event stream
 * with reconnect, optimistic sends and every action on the chat. The oRPC client is passed in so
 * each platform brings its own transport.
 */
export function useBotChat({
  client,
  botId,
  topic = null,
  pageSize = 100,
  onEvent,
  reader = null,
  audience = null,
  readAudience,
  onAudienceChanged,
  sentFrom,
}: UseBotChatOptions): BotChat {
  const [state, take] = useReducer(chatReducer, initialChatState);
  // The live events heard and not yet taken. What happens here (an answer, a history read) goes
  // after them, as it would have had each event been taken the moment it came.
  const takeHeard = useRef(() => {});
  const dispatch = useCallback((action: ChatAction) => {
    takeHeard.current();
    take(action);
  }, []);
  const [connected, setConnected] = useState(false);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [gone, setGone] = useState(false);
  const goneRef = useRef(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [historyTry, setHistoryTry] = useState(0);
  const readAudienceRef = useRef(readAudience);
  readAudienceRef.current = readAudience;
  const seen = useCallback(async () => {
    const readers = audience ?? (await readAudienceRef.current?.()) ?? null;
    return readers === null ? {} : { audience: readers };
  }, [audience]);
  const onAudienceRef = useRef(onAudienceChanged);
  onAudienceRef.current = onAudienceChanged;
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  const readerRef = useRef(reader);
  readerRef.current = reader;
  const stateRef = useRef(state);
  stateRef.current = state;
  // What a failed message carried, so a retry sends the same message.
  const outbox = useRef(new Map<string, OutgoingMessage>());
  const markRef = useRef(sentFrom);
  markRef.current = sentFrom;
  const marked = useCallback(
    async () => (await markRef.current?.({ botId, topic: topic ?? null })) ?? {},
    [botId, topic],
  );

  // A turn's end and a refresh each read the history; only the newest read may land, so a slow
  // earlier read cannot replace a page that already holds a newer reply.
  const latestRead = useRef(0);
  const markGone = useCallback(() => {
    goneRef.current = true;
    setGone(true);
  }, []);
  const loadLatest = useCallback(
    async (signal?: AbortSignal) => {
      const read = ++latestRead.current;
      const readAt = Date.now();
      try {
        const page = await client.bots.history({ botId, topic, limit: pageSize }, { signal });
        if (!signal?.aborted && read === latestRead.current) {
          setHistoryFailed(false);
          dispatch({ type: "history", items: page.items, cursor: page.cursor, readAt });
        }
        return page.items;
      } catch (error) {
        if (!signal?.aborted && isClosed(error)) markGone();
        else if (!signal?.aborted && read === latestRead.current) setHistoryFailed(true);
        throw error;
      }
    },
    [client, botId, topic, pageSize, markGone],
  );

  useEffect(() => {
    const controller = new AbortController();
    goneRef.current = false;
    setGone(false);
    void keepLive(
      controller.signal,
      async ({ signal, opened }) => {
        try {
          const stream = await client.bots.events({ botId, topic }, { signal });
          // Load after subscribing so nothing falls between history and the first live event; the
          // stream opens with `sync`, which drops what the chat showed live and no longer runs.
          await loadLatest(signal).catch(() => undefined);
          // A reply streams a piece every few milliseconds. Each one applied on its own is a render,
          // and renders that close together never leave the thread's deferred redraw time to
          // finish, so the chat would stand still until the turn ends: they go in batches.
          const heard: { event: ChatEvent; at: number }[] = [];
          let timer: ReturnType<typeof setTimeout> | null = null;
          const apply = () => {
            if (timer) clearTimeout(timer);
            timer = null;
            if (signal.aborted) return;
            for (const { event, at } of heard.splice(0)) {
              take({ type: "event", event, at });
              if (event.type === "turn.end" || event.type === "refresh") {
                void loadLatest(signal).catch(() => undefined);
              }
              onEventRef.current?.(event);
            }
          };
          takeHeard.current = apply;
          let first = true;
          try {
            for await (const event of stream) {
              // The response opens before the server reaches the Bot, so only an event proves the
              // stream works; a refusal that follows keeps the growing pause.
              if (first) {
                first = false;
                setConnected(true);
                opened();
              }
              heard.push({ event, at: Date.now() });
              timer ??= setTimeout(apply, LIVE_BATCH_MS);
            }
          } finally {
            apply();
            if (takeHeard.current === apply) takeHeard.current = () => {};
          }
        } catch (error) {
          if (!signal.aborted && isClosed(error)) markGone();
          throw error;
        }
      },
      {
        done: () => goneRef.current,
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
  }, [client, botId, topic, loadLatest, markGone, historyTry]);

  const deliver = useCallback(
    async (id: string, text: string, files: StagedFile[], options: SendOptions) => {
      const { how, note } = options;
      try {
        const accepted = await client.bots.send({
          botId,
          topic,
          text,
          clientId: id,
          ...stagedInput(files),
          ...(how ? { how } : {}),
          ...(note ? { note } : {}),
          ...(await marked()),
          ...(await seen()),
        });
        outbox.current.delete(id);
        dispatch({
          type: "accepted",
          id,
          mode: accepted.mode,
          ...(accepted.id ? { queueId: accepted.id } : {}),
        });
      } catch (error) {
        outbox.current.set(id, { text, files, ...options });
        const stoppedBy = sendStopOf(error);
        dispatch({
          type: "sendFailed",
          id,
          ...(stoppedBy ? { stoppedBy } : notTakenSend(error) ? { notTaken: true as const } : {}),
          ...(notKeptApart(error) ? { notKeptApart: true as const } : {}),
          ...(onOtherComputer(error) ? { otherComputer: true as const } : {}),
          ...(audienceChanged(error) ? { audienceChanged: true as const } : {}),
        });
        if (audienceChanged(error)) onAudienceRef.current?.();
      }
    },
    [client, botId, topic, seen, marked],
  );

  const submit = useCallback(
    async (id: string, text: string, files: StagedFile[], options: SendOptions) => {
      const trimmed = text.trim();
      if (!trimmed && files.length === 0) return;
      // The chat shows a note's quote apart from the words, as the stored message will.
      const quoted = options.note ? splitNoteQuote(trimmed) : null;
      dispatch({
        type: "sent",
        id,
        text: quoted ? quoted.rest : trimmed,
        at: Date.now(),
        ...(files.length ? { attachments: files.map((file) => file.local) } : {}),
        ...(quoted ? { note: quoted.note } : {}),
        insteadOfAnswer:
          stateRef.current.asks.some((ask) => ask.kind === "question") &&
          !bySomeoneElse(stateRef.current.turn?.by, readerRef.current),
      });
      await deliver(id, trimmed, files, options);
    },
    [deliver],
  );

  const send = useCallback(
    (text: string, files: StagedFile[] = [], options: SendOptions = {}) =>
      submit(messageId(), text, files, options),
    [submit],
  );

  const retry = useCallback(
    async (pendingId: string) => {
      const message = stateRef.current.pending.find((each) => each.id === pendingId);
      if (!message) return;
      const next = retryMessage(message, outbox.current.get(pendingId));
      if (!next) return;
      dispatch({ type: "withdraw", id: pendingId });
      const { id, text, files, ...options } = next;
      await submit(id, text, files, options);
    },
    [submit],
  );

  const withdraw = useCallback(
    async (pendingId: string) => {
      const message = stateRef.current.pending.find((each) => each.id === pendingId);
      if (message?.state === "queued" && message.queueId) {
        dispatch({ type: "takingBack", id: pendingId, how: "away" });
        const removed = await client.bots.unqueue({ botId, topic, id: message.queueId }).then(
          (result) => result.removed,
          (error: unknown) => {
            dispatch({ type: "takingBack", id: pendingId, how: null });
            throw error;
          },
        );
        if (!removed) {
          dispatch({ type: "takingBack", id: pendingId, how: null });
          return null;
        }
      }
      outbox.current.delete(pendingId);
      dispatch({ type: "withdraw", id: pendingId });
      return message?.text ?? "";
    },
    [client, botId, topic],
  );

  /** Takes a queued message of the person out of the queue and sends it again as `change` says. */
  const requeue = useCallback(
    async (
      pendingId: string,
      change: (queueId: string) => Promise<{
        taken: boolean;
        sent?: { mode: Extract<ChatAction, { type: "requeued" }>["mode"]; id?: string };
      }>,
      text: (message: PendingMessage) => string,
    ) => {
      const message = stateRef.current.pending.find((each) => each.id === pendingId);
      if (message?.state !== "queued" || !message.queueId) return false;
      // It leaves the queue before the answer says where its changed copy went, so it stays till then.
      dispatch({ type: "takingBack", id: pendingId, how: "again" });
      const result = await change(message.queueId).catch((error: unknown) => {
        if (!notTakenSend(error)) {
          if (audienceChanged(error)) onAudienceRef.current?.();
          dispatch({ type: "takingBack", id: pendingId, how: null });
          throw error;
        }
        // It left the queue, and the reply declined it: it waits to be sent again.
        const words = text(message);
        dispatch({ type: "sendFailed", id: pendingId, notTaken: true, text: words });
        return null;
      });
      if (!result) return true;
      if (!result.taken || !result.sent) {
        dispatch({ type: "takingBack", id: pendingId, how: null });
        return false;
      }
      dispatch({
        type: "requeued",
        id: pendingId,
        text: text(message),
        mode: result.sent.mode,
        ...(result.sent.id ? { queueId: result.sent.id } : {}),
      });
      return true;
    },
    [],
  );

  const editQueued = useCallback(
    (pendingId: string, text: string) =>
      requeue(
        pendingId,
        async (id) => {
          const from = await marked();
          return client.bots.editQueued({
            botId,
            topic,
            id,
            text,
            clientId: pendingId,
            ...from,
            ...(await seen()),
          });
        },
        () => text.trim(),
      ),
    [requeue, client, botId, topic, seen, marked],
  );

  const sendQueuedNow = useCallback(
    (pendingId: string) =>
      requeue(
        pendingId,
        async (id) => {
          const from = await marked();
          return client.bots.sendQueuedNow({
            botId,
            topic,
            id,
            clientId: pendingId,
            ...from,
            ...(await seen()),
          });
        },
        (message) => message.text,
      ),
    [requeue, client, botId, topic, seen, marked],
  );

  const upload = useCallback(
    (file: File) => client.bots.upload({ botId, topic, file }),
    [client, botId, topic],
  );

  const resend = useCallback(
    async (rowId: number, text: string) => {
      const id = messageId();
      dispatch({ type: "rewound", rowId, id, text, at: Date.now() });
      try {
        const from = await marked();
        const readers = await seen();
        await client.bots.resend({ botId, topic, rowId, text, clientId: id, ...from, ...readers });
      } catch (error) {
        if (audienceChanged(error)) onAudienceRef.current?.();
        // Nothing changed in Hermes: the message and what followed it come back from the history.
        dispatch({ type: "withdraw", id });
        await loadLatest().catch(() => undefined);
        throw error;
      }
      dispatch({ type: "accepted", id, mode: "sent" });
      await loadLatest().catch(() => undefined);
    },
    [client, botId, topic, loadLatest, seen, marked],
  );

  const stop = useCallback(async () => {
    await client.bots.stop({ botId, topic }).catch(() => undefined);
  }, [client, botId, topic]);

  const respond = useCallback(
    async (ask: Ask, answer: AskAnswer, receipt: Receipt) => {
      dispatch({ type: "answered", askId: ask.id, receipt });
      try {
        const kept = await client.bots.respond({ botId, askId: ask.id, answer });
        if (kept.answer) dispatch({ type: "answerKept", askId: ask.id, answer: kept.answer });
        return kept.answered;
      } catch (error) {
        dispatch({ type: "answerFailed", askId: ask.id });
        throw error;
      }
    },
    [client, botId],
  );

  const aside = useCallback(
    async (question: string) => {
      const { id } = await client.bots.aside({ botId, topic, text: question });
      dispatch({ type: "asideAsked", id, kind: "btw", question, at: Date.now() });
    },
    [client, botId, topic],
  );

  const command = useCallback(
    async (name: string, arg: string) => {
      const result = await client.bots.command({ botId, topic, name, arg });
      if (result.action === "show" && result.text) {
        const id = `command-${messageId()}`;
        const question = `/${name}${arg ? ` ${arg}` : ""}`;
        dispatch({ type: "asideAsked", id, kind: "command", question, at: Date.now() });
        dispatch({ type: "asideAnswered", id, text: result.text });
      }
      return result;
    },
    [client, botId, topic],
  );

  const background = useCallback(
    async (request: string, files: StagedFile[] = []) => {
      const { id } = await client.bots.background({
        botId,
        topic,
        text: request,
        ...stagedInput(files),
        ...(await seen()),
      });
      // The stream brings it too; shown now so the card does not wait for it.
      const event = { type: "background", id, request, status: "running", at: Date.now() } as const;
      dispatch({ type: "event", event, at: event.at });
    },
    [client, botId, topic, seen],
  );

  const dismissAside = useCallback(
    (id: string) => {
      const kind = stateRef.current.asides.find((aside) => aside.id === id)?.kind;
      dispatch({ type: "dismissAside", id });
      if (kind === "background")
        void client.bots.dismissBackground({ botId, topic, id }).catch(() => undefined);
    },
    [client, botId, topic],
  );

  // A reaction shows at once; the server's answer then puts the row's reactions as Hermes keeps
  // them, and a refusal puts back what the row showed before.
  const react = useCallback(
    async (reaction: string | null, rowId?: number) => {
      const before = rowId !== undefined ? stateRef.current.reactions[rowId] : undefined;
      if (rowId !== undefined) {
        const others = rowReactions(stateRef.current, rowId).filter((r) => r.author !== "user");
        const reactions = reaction ? [...others, { emoji: reaction, author: "user" }] : others;
        dispatch({ type: "reactions", rowId, heard: { reactions, at: Number.POSITIVE_INFINITY } });
      }
      try {
        const result = await client.bots.react({
          botId,
          topic,
          emoji: reaction,
          ...(rowId !== undefined ? { rowId } : {}),
        });
        dispatch({
          type: "reactions",
          rowId: result.rowId,
          heard: { reactions: result.reactions, at: Date.now() },
        });
      } catch (error) {
        if (rowId !== undefined) dispatch({ type: "reactions", rowId, heard: before ?? null });
        throw error;
      }
    },
    [client, botId, topic],
  );

  const stopHelper = useCallback(
    async (helperId: string) => {
      await client.bots.stopHelper({ botId, topic, helperId });
    },
    [client, botId, topic],
  );

  const control = useCallback(
    async (target: ControlTarget, action: "pause" | "resume" | "clear") => {
      await client.bots.control({ botId, topic, target, action });
    },
    [client, botId, topic],
  );

  const setAskFirst = useCallback(
    async (on: boolean) => {
      await client.bots.setAskFirst({ botId, topic, on });
    },
    [client, botId, topic],
  );

  const loadOlder = useCallback(async () => {
    const cursor = stateRef.current.cursor;
    if (!cursor) return;
    setLoadingOlder(true);
    try {
      const page = await client.bots.history({ botId, topic, limit: pageSize, cursor });
      dispatch({ type: "older", items: page.items, cursor: page.cursor });
    } finally {
      setLoadingOlder(false);
    }
  }, [client, botId, topic, pageSize]);

  // Pages of the largest size, read back from the oldest loaded row until `until` holds for one.
  const readOlder = useCallback(
    async (maxPages: number, until?: (items: HistoryItem[]) => boolean) => {
      let cursor = stateRef.current.cursor;
      if (!cursor) return false;
      setLoadingOlder(true);
      try {
        for (let page = 0; cursor && page < maxPages; page++) {
          const older = await client.bots.history({ botId, topic, limit: 500, cursor });
          dispatch({ type: "older", items: older.items, cursor: older.cursor });
          if (until?.(older.items)) return true;
          cursor = older.cursor;
        }
        return false;
      } finally {
        setLoadingOlder(false);
      }
    },
    [client, botId, topic],
  );

  const loadAll = useCallback(
    async (maxPages = 50) => {
      await readOlder(maxPages);
    },
    [readOlder],
  );

  const loadTo = useCallback(
    async (rowId: number, maxPages = 50) => {
      const holds = (items: HistoryItem[]) =>
        items.some((item) => item.kind === "message" && item.rowId === rowId);
      const { items } = stateRef.current;
      if (holds(items)) return true;
      // A pressed note brings the person back before the chat has read what came meanwhile.
      const newer = items.every((item) => item.kind !== "message" || (item.rowId ?? 0) < rowId);
      if (newer && holds(await loadLatest())) return true;
      return readOlder(maxPages, holds);
    },
    [loadLatest, readOlder],
  );

  const retryHistory = useCallback(() => setHistoryTry((n) => n + 1), []);

  const dismissNotice = useCallback((key: string) => dispatch({ type: "dismissNotice", key }), []);

  const openNote = useCallback(() => {
    const note = stateRef.current.lookout;
    if (!note || note.opened) return;
    // The explanation is already here; the server only records the opening.
    dispatch({
      type: "event",
      event: { type: "lookout", note: { ...note, opened: true } },
      at: Date.now(),
    });
    void client.lookout.open({ id: note.id }).catch(() => undefined);
  }, [client]);

  const explainNote = useCallback(
    async (depth: LookoutDepth) => {
      const note = stateRef.current.lookout;
      if (!note) return false;
      const explained = await client.lookout.explain({ id: note.id, depth }).catch(() => null);
      if (!explained) return false;
      dispatch({ type: "event", event: { type: "lookout", note: explained }, at: Date.now() });
      return true;
    },
    [client],
  );

  const answerNote = useCallback(
    async (answer: LookoutAnswer) => {
      const note = stateRef.current.lookout;
      if (!note) return;
      dispatch({ type: "event", event: { type: "lookout", note: null }, at: Date.now() });
      await client.lookout.answer({ id: note.id, answer }).catch(() => undefined);
    },
    [client],
  );

  return {
    ...state,
    audience,
    connected,
    historyFailed,
    gone,
    loadingOlder,
    send,
    retry,
    withdraw,
    editQueued,
    sendQueuedNow,
    upload,
    resend,
    stop,
    respond,
    aside,
    background,
    command,
    dismissAside,
    react,
    stopHelper,
    control,
    setAskFirst,
    loadOlder,
    loadAll,
    loadTo,
    retryHistory,
    dismissNotice,
    openNote,
    explainNote,
    answerNote,
  };
}
