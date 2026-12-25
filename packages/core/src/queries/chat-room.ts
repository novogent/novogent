import type { AskAnswer, AskFirstState, ChatEvent } from "@novogent/api/schemas/chat";
import { failureFix, type TurnFailure } from "@novogent/api/schemas/turn-failure";
import { useTranslation } from "@novogent/i18n";
import type { BotFaceState } from "@novogent/tokens";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  mayChangeFiles,
  previewPaths,
  replyCheckpoints,
  threadWithoutCallMarks,
  splitFailure,
  timeline,
  useBotChat,
  type BotState,
  type BudgetStopper,
  type Helper,
  type MarkMessage,
  type Reader,
  type Receipt,
  type Step,
} from "../index.ts";
import { useApi } from "./api.ts";
import { snapshotKeys, type Snapshots } from "./chat-restore.ts";
import { useChatWords } from "./chat-words.ts";
import { useAudience, useReadAudience } from "./topic-actions.ts";
import { useRefreshTopics } from "./topics.ts";

/** A line Hermes shows over the chat, and the one that takes it away again by its `key`. */
export type ChatNotice = Extract<ChatEvent, { type: "notice" | "notice.clear" }>;

/**
 * A Bot's chat (its Bot Chat, or `topic`) as a screen draws it: the conversation in entries with
 * the routine runs and file restores that belong in it, what stops it, the files its replies drew,
 * its snapshots, its running commands and slash commands, and whether the Bot asks first here.
 * `name` is the Bot's, `manages` whether the person may let it stop asking.
 */
export function useChatRoom({
  botId,
  topic,
  name,
  reader,
  manages,
  sentFrom,
  onNotice,
}: {
  botId: string;
  topic: string | null;
  name: string;
  reader: Reader | null;
  manages: boolean;
  sentFrom?: MarkMessage;
  onNotice: (notice: ChatNotice) => void;
}) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const refreshTopics = useRefreshTopics();
  const at = useMemo(() => (topic ? { botId, topic } : { botId }), [botId, topic]);

  const onEvent = useCallback(
    (event: ChatEvent) => {
      // The lists put the topic active last on top, so it moves up as its turn starts.
      if (topic && (event.type === "turn.start" || event.type === "turn.end"))
        void refreshTopics(botId);
      if (event.type === "notice" || event.type === "notice.clear") onNotice(event);
      else if (event.type === "turn.end" || event.type === "step.end") {
        void queryClient.invalidateQueries({ queryKey: orpc.bots.processes.key({ input: at }) });
        if (event.type === "turn.end")
          void queryClient.invalidateQueries({
            queryKey: orpc.checkpoints.list.key({ input: at }),
          });
      } else if (event.type === "refresh") {
        // A restore made from another app took a reply out of the history and left its record.
        for (const queryKey of snapshotKeys(orpc)) void queryClient.invalidateQueries({ queryKey });
      } else if (event.type === "info" && event.askFirst !== undefined) {
        void queryClient.invalidateQueries({ queryKey: orpc.bots.askFirst.key({ input: at }) });
      }
    },
    [queryClient, orpc, at, botId, topic, refreshTopics, onNotice],
  );
  const audience = useAudience(botId, topic);
  const readAudience = useReadAudience(botId, topic);
  const chat = useBotChat({
    client,
    botId,
    topic,
    onEvent,
    reader,
    audience: audience?.revision ?? null,
    readAudience: async () => (await readAudience())?.revision ?? null,
    onAudienceChanged: () => void refreshTopics(botId),
    ...(sentFrom ? { sentFrom } : {}),
  });

  // The pause and the budgets as the server keeps them win over a refused send, so a company or a
  // Bot let work again since shows no stop; before they load, the refusal names what held it.
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  const paused = budget.data ? budget.data.paused !== null : chat.error === "paused";
  const stoppedBy = budget.data
    ? (budget.data.bots.find((each) => each.botId === botId)?.stoppedBy ?? null)
    : refusedBy(chat.error);

  // A routine that shows its results as cards keeps them out of the chat's history; its runs are
  // read beside it and drawn where each ended. Topics hold no routine results.
  const runs = useQuery({
    ...orpc.routines.recentRuns.queryOptions({ input: { botId, limit: 80 } }),
    enabled: !topic,
    refetchInterval: (query) =>
      query.state.data?.some((run) => run.outcome === "running") ? 5_000 : 30_000,
    meta: { ownErrorState: true },
  });
  // While older history is still to load, a run or a restore older than what is shown waits for it.
  const since = useMemo(() => {
    const first = chat.items.find((item) => item.at !== null)?.at ?? null;
    return chat.cursor !== null && first !== null ? first * 1000 : null;
  }, [chat.items, chat.cursor]);
  const chatRuns = useMemo(() => {
    const listed = topic ? [] : (runs.data ?? []);
    return since === null
      ? listed
      : listed.filter((run) => (run.endedAt ?? run.startedAt ?? 0) >= since);
  }, [topic, runs.data, since]);
  const restoreList = useQuery({
    ...orpc.checkpoints.restores.queryOptions({ input: at }),
    meta: { ownErrorState: true },
  });
  const restores = useMemo(() => {
    const listed = restoreList.data ?? [];
    return since === null ? listed : listed.filter((restore) => restore.at >= since);
  }, [restoreList.data, since]);
  const { entries, failure } = useMemo(
    () => splitFailure(chat, threadWithoutCallMarks(timeline(chat, chatRuns, restores))),
    [chat, chatRuns, restores],
  );

  // Hermes's snapshots are read once a finished reply in view may have changed files.
  const changedFiles = useMemo(
    () =>
      entries.some((entry) => entry.kind === "turn" && !entry.live && mayChangeFiles(entry.groups)),
    [entries],
  );
  const snapshotList = useQuery({
    ...orpc.checkpoints.list.queryOptions({ input: at }),
    enabled: changedFiles,
    meta: { ownErrorState: true },
  });
  const busy = chat.turn !== null || chat.state === "thinking" || chat.state === "working";
  const snapshots = useMemo<Snapshots>(
    () => ({
      botId,
      topic,
      enabled: snapshotList.data?.enabled ?? null,
      byReply: snapshotList.data
        ? replyCheckpoints(entries, snapshotList.data.checkpoints)
        : new Map(),
      running: busy,
    }),
    [botId, topic, snapshotList.data, entries, busy],
  );

  // Each finished turn may have rewritten a preview's file (a preview's prompt is answered that way).
  const [turnsDone, setTurnsDone] = useState(0);
  const hadTurn = useRef(false);
  useEffect(() => {
    if (chat.turn) hadTurn.current = true;
    else if (hadTurn.current) {
      hadTurn.current = false;
      setTurnsDone((done) => done + 1);
    }
  }, [chat.turn]);
  const paths = useMemo(
    () =>
      previewPaths([
        ...chat.items.map((item) => (item.kind === "message" ? item.previews : undefined)),
        ...(topic ? [] : (runs.data ?? [])).map((run) => run.previews),
        chat.previews,
      ]),
    [chat.items, chat.previews, runs.data, topic],
  );
  const previewChat = useMemo(
    () => ({
      botId,
      paths,
      botName: name,
      version: turnsDone,
      reports: true,
      onSend: (prompt: string) =>
        client.bots
          .send({
            ...at,
            text: prompt,
            hidden: true,
            ...(chat.audience === null ? {} : { audience: chat.audience }),
          })
          .then(() => undefined),
    }),
    [client, botId, at, name, paths, turnsDone, chat.audience],
  );

  const askFirst = useQuery({
    ...orpc.bots.askFirst.queryOptions({ input: at }),
    enabled: chat.loaded,
    retry: false,
    meta: { ownErrorState: true },
  });
  // Only someone who manages the Bot lets it stop asking, so anyone else sees the choice once it is
  // off, to turn asking back on.
  const askFirstShown: AskFirstState | null =
    askFirst.data === "on" && !manages ? null : (askFirst.data ?? null);
  const { setAskFirst: switchAskFirst } = chat;
  const { refetch: readAskFirst } = askFirst;
  const setAskFirst = useCallback(
    (on: boolean): void => {
      switchAskFirst(on).then(
        () => {
          void readAskFirst();
          if (!on)
            tell({
              text: t("asks.stopAsking.done", { name }),
              action: { label: t("asks.stopAsking.resume"), onPress: () => setAskFirst(true) },
            });
        },
        () => tell({ tone: "error", text: t("asks.stopAsking.failed") }),
      );
    },
    [switchAskFirst, readAskFirst, tell, t, name],
  );

  const processes = useQuery({
    ...orpc.bots.processes.queryOptions({ input: at }),
    enabled: chat.connected,
    refetchInterval: chat.turn ? 5_000 : 20_000,
    retry: false,
    meta: { ownErrorState: true },
  });
  const commands = useQuery({
    ...orpc.bots.commands.queryOptions({ input: at }),
    enabled: chat.loaded,
    staleTime: 5 * 60_000,
    retry: false,
    meta: { ownErrorState: true },
  });

  const { asks, respond: answerAsk } = chat;
  const respond = useCallback(
    async (askId: string, answer: AskAnswer, receipt: Receipt) => {
      const ask = asks.find((each) => each.id === askId);
      return ask ? answerAsk(ask, answer, receipt) : false;
    },
    [asks, answerAsk],
  );
  const helpers = useMemo(
    () => helpersOf(Object.values(chat.helpers), chat.turn?.startedAt ?? null),
    [chat.helpers, chat.turn],
  );

  return {
    chat,
    at,
    audience,
    refreshAudience: () => void refreshTopics(botId),
    paused,
    stoppedBy,
    chatRuns,
    entries,
    /** The failure the chat ends with, drawn as a card after the thread. */
    failure,
    busy,
    snapshots,
    previewChat,
    turnsDone,
    /** What the Bot does before a risky step, and the same as the person may change it. */
    askFirst: askFirst.data ?? null,
    askFirstShown,
    setAskFirst,
    processes: processes.data ?? [],
    stopProcess: (processId: string) =>
      client.bots.stopProcess({ ...at, processId }).then(() => void processes.refetch()),
    commands: commands.data ?? [],
    respond,
    helpers,
  };
}

const refusedBy = (error: string | null): BudgetStopper | null => {
  switch (error) {
    case "budget_bot":
      return "bot";
    case "budget_team":
      return "team";
    case "budget_teamPause":
      return "teamPause";
    case "budget_company":
      return "company";
    case "budget_plan":
      return "plan";
    default:
      return null;
  }
};

/** The helpers of the turn being written, and the earlier ones while any of them is still out. */
function helpersOf(helpers: Helper[], turnAt: number | null) {
  const turn = helpers.filter((helper) => turnAt !== null && helper.turnAt === turnAt);
  const background = helpers.filter((helper) => turnAt === null || helper.turnAt !== turnAt);
  const out = background.some(({ status }) => status === "running" || status === "queued");
  return { turn, background: out ? background : [] };
}

/** The face a chat shows: its state, "done" for 1.6 s after a turn, "typing" while the person writes. */
export function useFaceState(state: BotState, typing: boolean, reachable: boolean): BotFaceState {
  const [settled, setSettled] = useState(true);
  useEffect(() => {
    if (state !== "done") return;
    setSettled(false);
    const timer = setTimeout(() => setSettled(true), 1600);
    return () => clearTimeout(timer);
  }, [state]);
  if (!reachable) return "offline";
  if (state === "done") return settled ? (typing ? "typing" : "idle") : "done";
  if (state === "idle" && typing) return "typing";
  return state;
}

/**
 * The line under the Bot's name: the step it is on, else its state, or `about` while it is idle.
 * `activity` is that step alone, null while none runs.
 */
export function useChatStatus(
  steps: Record<string, Step> | undefined,
  face: BotFaceState,
  about: string,
): { status: string; activity: string | null } {
  const { t, step: stepWords } = useChatWords();
  const running = useMemo(
    () => Object.values(steps ?? {}).findLast((step) => step.status === "running"),
    [steps],
  );
  if (face === "working" && running) {
    const { words, detail } = stepWords(running, "running");
    const activity = [words, detail].filter(Boolean).join(" · ");
    return { status: activity, activity };
  }
  return {
    status: face === "idle" || face === "typing" ? about : t(`botState.${face}`),
    activity: null,
  };
}

/**
 * A stored message to bring into view: reads older pages until it is loaded and says when it is
 * gone. `target` is its row until the thread shows it and calls `reached`.
 */
export function useRowTarget(loadTo: (rowId: number) => Promise<boolean>) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const [target, setTarget] = useState<number | null>(null);
  const show = useCallback(
    (rowId: number) => {
      setTarget(rowId);
      loadTo(rowId).then(
        (found) => {
          if (found) return;
          setTarget(null);
          tell({ text: t("chat.pins.gone") });
        },
        () => {
          setTarget(null);
          tell({ tone: "error", text: t("chat.cantOpen.body") });
        },
      );
    },
    [loadTo, t, tell],
  );
  const reached = useCallback(() => setTarget(null), []);
  return { target, show, reached };
}

/** What an earlier failed reply's line in the thread says: that it did not finish, and a known cause. */
export function useFailedWords(name: string, failure: TurnFailure | undefined): string {
  const { t } = useTranslation();
  const fix = failureFix(failure);
  const said = t("chat.failed", { name });
  if (!fix) return said;
  return `${said} ${t(`chat.failure.why.${fix}`, { service: failure?.service ?? t("chat.failure.service") })}`;
}
