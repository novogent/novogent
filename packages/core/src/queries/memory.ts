import type { AppRouterClient } from "@novogent/api/routers/index";
import type {
  Learning,
  LearningSettings,
  MemoryEntry,
  MemoryKind,
  MemoryOverview,
  PendingWrite,
} from "@novogent/api/schemas/memory";
import { useTranslation } from "@novogent/i18n";
import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import {
  createForgetQueue,
  type ForgetQueue,
  groupMemory,
  MEMORY_KINDS,
  memoryEntryKey,
  rememberRequest,
  roomAfterEdit,
  roomLevel,
  roomShare,
} from "../knowledge/index.ts";
import type { MarkMessage } from "../react/use-bot-chat.ts";
import { dateFormat } from "../reader-clock.ts";
import { errorCode } from "../voice/problems.ts";
import { type Api, useApi } from "./api.ts";
import { changeCached } from "./change-cached.ts";

/** The Bot page's memory tile: "7 things", "Empty", or no note while the count is unknown. */
export function useMemoryNote(botId: string): { label: string; note?: string } {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const count = useQuery({
    ...orpc.memory.list.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  }).data?.entries.length;
  return {
    label: t("memory.tile"),
    note:
      count === undefined
        ? undefined
        : count === 0
          ? t("memory.tileEmpty")
          : t("memory.tileCount", { count }),
  };
}

/** The company's memory service: whether it is on, and which Bot keeps it. */
export function useMemoryService() {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.memory.service.queryOptions(),
    staleTime: 60_000,
    meta: { ownErrorState: true },
  });
}

interface BotQueue {
  queue: ForgetQueue;
  /** Says that a forget failed, in the reader's words of the moment. */
  onFailed: (error: unknown) => void;
}

// One queue per Bot and server for the whole app, so a forget still lands after its page closes.
const queues = new Map<AppRouterClient, Map<string, BotQueue>>();

function queueFor(
  { client, orpc }: Pick<Api, "client" | "orpc">,
  queryClient: QueryClient,
  botId: string,
  delayMs: number,
): BotQueue {
  const bots = queues.get(client) ?? new Map<string, BotQueue>();
  queues.set(client, bots);
  const known = bots.get(botId);
  if (known) return known;
  const listKey = orpc.memory.list.queryKey({ input: { botId } });
  const created: BotQueue = {
    onFailed: () => undefined,
    queue: createForgetQueue({
      delayMs,
      commit: async (id) => {
        try {
          await client.memory.forget({ botId, id });
        } finally {
          await queryClient.invalidateQueries({ queryKey: listKey });
        }
      },
      onFailed: (_id, error) => created.onFailed(error),
    }),
  };
  bots.set(botId, created);
  return created;
}

/** Sends every forget held back for its undo, for an app that is going away. */
export function flushForgets(): void {
  for (const bots of queues.values()) for (const { queue } of bots.values()) void queue.flush();
}

/** After asking the Bot to remember something, the list looks for the new entry this long. */
const WATCH_MS = 45_000;

/**
 * What a Bot remembers and every change to it. Hermes cannot put a forgotten entry back, so a
 * forget waits `undoMs` for its undo; `onForgotten` shows the notice that offers it, and may
 * release it earlier.
 */
export function useBotMemory({
  botId,
  name,
  undoMs,
  onForgotten,
}: {
  botId: string;
  name: string;
  undoMs: number;
  onForgotten: (undo: { undo: () => void; release: () => void }) => void;
}) {
  const { t } = useTranslation();
  const api = useApi();
  const { client, orpc, tell } = api;
  const queryClient = useQueryClient();
  const input = { botId };
  const listKey = orpc.memory.list.queryKey({ input });
  const [watching, setWatching] = useState(false);
  const list = useQuery({
    ...orpc.memory.list.queryOptions({ input }),
    meta: { ownErrorState: true },
    refetchInterval: watching ? 4000 : false,
  });
  const entry = queueFor(api, queryClient, botId, undoMs);
  const { queue } = entry;
  const hidden = useSyncExternalStore(queue.subscribe, queue.hidden, queue.hidden);

  useEffect(() => {
    entry.onFailed = (error) =>
      tell({
        tone: "error",
        text: t(
          errorCode(error) === "MEMORY_CHANGED" ? "memory.forgetChanged" : "memory.forgetFailed",
        ),
      });
  }, [entry, tell, t]);

  useEffect(() => {
    if (!watching) return;
    const timer = setTimeout(() => setWatching(false), WATCH_MS);
    return () => clearTimeout(timer);
  }, [watching]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: listKey });
  return {
    list,
    hidden,
    refresh,
    /** Looks for the entry the Bot was just asked to save. */
    watch: () => setWatching(true),
    forget: ({ id }: MemoryEntry) => {
      queue.forget(id);
      onForgotten({ undo: () => queue.undo(id), release: () => queue.release(id) });
    },
    /** The new text shows at once; the entry's new id arrives with the next read. */
    saved: (changed: MemoryEntry, text: string) => {
      queryClient.setQueryData(listKey, (data) =>
        data
          ? {
              ...data,
              entries: data.entries.map((each) =>
                each.id === changed.id ? { ...each, text } : each,
              ),
            }
          : data,
      );
      void refresh();
    },
    forgetAll: async () => {
      queue.clear();
      await client.memory.forgetAll(input);
      queryClient.setQueryData(listKey, (data) =>
        data
          ? {
              ...data,
              entries: [],
              room: {
                work: { ...data.room.work, used: 0 },
                people: { ...data.room.people, used: 0 },
              },
            }
          : data,
      );
      tell({ tone: "success", text: t("memory.forgetAll.done", { name }) });
      void refresh();
    },
  };
}

/**
 * The entries as a list shows them: by kind with the room each has left, without those whose forget
 * waits, and which one is being edited or just landed from an edit.
 */
export function useMemoryEntries(
  overview: MemoryOverview,
  hidden: ReadonlySet<string>,
  { onSaved, onForget }: Pick<MemoryChanges, "onSaved" | "onForget">,
) {
  const { t, i18n } = useTranslation();
  const [editing, setEditing] = useState<string | null>(null);
  const [landed, setLanded] = useState<{ kind: MemoryKind; text: string } | null>(null);
  const hiddenKeys = new Set([...hidden].map(memoryEntryKey));
  const visible = overview.entries.filter((entry) => !hiddenKeys.has(memoryEntryKey(entry.id)));
  const groups = groupMemory(visible);
  const percent = new Intl.NumberFormat(i18n.language, {
    style: "percent",
    maximumFractionDigits: 0,
  });

  useEffect(() => {
    if (!landed) return;
    const timer = setTimeout(() => setLanded(null), 1600);
    return () => clearTimeout(timer);
  }, [landed]);

  return {
    count: visible.length,
    stopEditing: () => setEditing(null),
    kinds: MEMORY_KINDS.flatMap((kind) => {
      const entries = groups[kind];
      if (entries.length === 0) return [];
      const room = overview.room[kind];
      const share = roomShare(room.used, room.limit);
      return [
        {
          kind,
          on: room.on,
          tight: roomLevel(room.used, room.limit) !== "plenty",
          room: share === null ? null : t("memory.room", { share: percent.format(share) }),
          entries: entries.map((entry) => {
            const key = memoryEntryKey(entry.id);
            return {
              key,
              entry,
              editing: editing === key,
              landed: landed !== null && landed.kind === kind && landed.text === entry.text,
              edit: () => setEditing(key),
              /** Leaves the editor with the saved text, or null when nothing was saved. */
              done: (saved: string | null) => {
                setEditing(null);
                if (saved === null) return;
                setLanded({ kind, text: saved });
                onSaved(entry, saved);
              },
              forget: () => {
                if (editing === key) setEditing(null);
                onForget(entry);
              },
            };
          }),
        },
      ];
    }),
  };
}

interface MemoryChanges {
  onSaved: (entry: MemoryEntry, text: string) => void;
  onForget: (entry: MemoryEntry) => void;
}

/** What the reader needs to know of the memory's files, without their own words. */
export function useMemoryFiles(overview: MemoryOverview): string[] {
  const { t, i18n } = useTranslation();
  const number = new Intl.NumberFormat(i18n.language);
  const files: Record<MemoryKind, string> = { work: "MEMORY.md", people: "USER.md" };
  return MEMORY_KINDS.flatMap((kind) => {
    const { used, limit } = overview.room[kind];
    return limit === null
      ? []
      : t("memory.fileRoom", {
          file: files[kind],
          used: number.format(used),
          limit: number.format(limit),
        });
  });
}

/** One entry's text while a person changes it in place. */
export function useMemoryEntryEdit({
  botId,
  name,
  entry,
  overview,
  onDone,
}: {
  botId: string;
  name: string;
  entry: MemoryEntry;
  overview: MemoryOverview;
  /** Leaves the editor with the saved text, or null when nothing was saved. */
  onDone: (saved: string | null) => void;
}) {
  const { t } = useTranslation();
  const { client } = useApi();
  const [text, setText] = useState(entry.text);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<"failed" | "changed" | "full" | null>(null);
  const room = roomAfterEdit(overview, entry, text);
  const empty = text.trim().length === 0;

  const save = async () => {
    if (saving || empty || !room.fits) return;
    if (text.trim() === entry.text) return onDone(null);
    setSaving(true);
    setProblem(null);
    try {
      await client.memory.edit({ botId, id: entry.id, text });
      onDone(text.trim());
    } catch (error) {
      const code = errorCode(error);
      setProblem(
        code === "MEMORY_CHANGED" ? "changed" : code === "MEMORY_FULL" ? "full" : "failed",
      );
      setSaving(false);
    }
  };
  return {
    text,
    setText: (next: string) => {
      setText(next);
      if (problem === "full" || problem === "failed") setProblem(null);
    },
    saving,
    /** Hermes holds another text now, so this edit cannot be saved. */
    changed: problem === "changed",
    ready: !empty && room.fits && problem !== "changed",
    notice:
      problem === "changed"
        ? t("memory.changed", { name })
        : problem === "failed"
          ? t("memory.saveFailed")
          : !room.fits
            ? t("memory.over", { count: room.over, name })
            : problem === "full"
              ? t("memory.tooLong", { name })
              : null,
    save: () => void save(),
  };
}

/**
 * "Tell {name} something to remember": the words go to the Bot Chat as a request, and the Bot saves
 * them with its own memory tool. `onSent` lets the list watch for the new entry; `sentFrom` names
 * the computer the message left from, where there is one.
 */
export function useRemember(botId: string, onSent: () => void, sentFrom?: MarkMessage) {
  const { client } = useApi();
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ready = text.trim().length > 0 && state !== "sending";

  useEffect(() => () => clearTimeout(timer.current), []);

  const send = async () => {
    if (!ready) return;
    setState("sending");
    try {
      const from = sentFrom ? await sentFrom({ botId, topic: null }) : {};
      await client.bots.send({ botId, text: rememberRequest(text), ...from });
      setText("");
      setState("sent");
      onSent();
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setState("idle"), 4000);
    } catch {
      setState("failed");
    }
  };
  return {
    text,
    setText: (next: string) => {
      setText(next);
      if (state === "sent" || state === "failed") setState("idle");
    },
    state,
    ready,
    send: () => void send(),
  };
}

// Background writes appear on their own after a turn, so the list looks again now and then.
const REFRESH_MS = 15_000;

/** How a Bot learns on its own, and the writes that wait for a person. */
export function useLearning(botId: string) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.memory.learning.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
    refetchInterval: REFRESH_MS,
  });
}

/** A write that waits for a person: where it came from, and saving or skipping it. */
export function usePendingWrite(botId: string, name: string, write: PendingWrite) {
  const { t, i18n } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const answer = useMutation(
    orpc.memory.answerWrite.mutationOptions({
      onSuccess: (_result, input) => {
        if (input.apply) tell({ tone: "success", text: t("memory.learning.saved", { name }) });
        void queryClient.invalidateQueries({ queryKey: orpc.memory.key() });
      },
      onError: (error) => {
        const code = errorCode(error);
        tell({
          tone: "error",
          text:
            code === "WRITE_REFUSED"
              ? t("memory.learning.refused")
              : code === "BOT_BUSY"
                ? t("memory.learning.busy", { name })
                : t("memory.learning.answerFailed"),
        });
        void queryClient.invalidateQueries({ queryKey: orpc.memory.learning.key() });
      },
    }),
  );
  return {
    source: [
      t(write.kind === "memory" ? "memory.learning.kindMemory" : "memory.learning.kindSkill"),
      t(write.background ? "memory.learning.fromReview" : "memory.learning.fromChat"),
    ].join(" · "),
    when: dateFormat(i18n.language, { dateStyle: "medium", timeStyle: "short" }).format(write.at),
    busy: answer.isPending,
    saving: answer.isPending && answer.variables.apply,
    reply: (apply: boolean) => answer.mutate({ botId, kind: write.kind, id: write.id, apply }),
  };
}

const SWITCHES = [
  { key: "review", label: "memory.learning.review", hint: "memory.learning.reviewHint" },
  { key: "askMemory", label: "memory.learning.askMemory", hint: "memory.learning.askMemoryHint" },
  { key: "askSkills", label: "memory.learning.askSkills", hint: "memory.learning.askSkillsHint" },
] as const satisfies readonly { key: keyof LearningSettings; label: string; hint: string }[];

/**
 * The switches of how a Bot learns; null until they are read. `send` replaces the plain client
 * where a change must outlive the page that made it.
 */
export function useLearningSwitches(
  botId: string,
  name: string,
  send?: AppRouterClient["memory"]["setLearning"],
) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const { queryKey } = orpc.memory.learning.queryOptions({ input: { botId } });
  const learning = useLearning(botId).data;
  const change = useMutation({
    mutationFn: (next: Partial<LearningSettings>) =>
      (send ?? client.memory.setLearning)({ botId, change: next }),
    onMutate: async (next) => ({
      before: await changeCached<Learning>(queryClient, queryKey, (data) => ({
        ...data,
        settings: { ...data.settings, ...next },
      })),
    }),
    onError: (_error, _next, context) => {
      if (context?.before) queryClient.setQueryData(queryKey, context.before);
      tell({ tone: "error", text: t("memory.learning.changeFailed") });
    },
  });
  if (!learning) return null;
  const { settings, keptApart } = learning;
  return {
    /** The Bot's know-how and memory live where its own review does not reach. */
    keptApart,
    switches: SWITCHES.filter(({ key }) => !keptApart || key === "askSkills").map(
      ({ key, label, hint }) => ({
        key,
        label: t(label, { name }),
        hint: t(hint, { name }),
        on: settings[key],
        busy: change.isPending && change.variables[key] !== undefined,
        turn: (on: boolean) => change.mutate({ [key]: on }),
      }),
    ),
  };
}
