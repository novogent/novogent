import { UNAVAILABLE_COMMANDS, type AskAnswer, type ChatEvent } from "@novogent/api/schemas/chat";
import { noteQuote, splitNoteQuote } from "@novogent/api/schemas/lookout";
import type { ChatPin } from "@novogent/api/schemas/pins";
import {
  chatMarkdown,
  bySomeoneElse,
  withQuotes,
  findIn,
  lastUserRow,
  looseAsks,
  looseConnections,
  parseSlash,
  reactionExpression,
  readerOf,
  mayChangeFiles,
  replyCheckpoints,
  previewPaths,
  startHit,
  stepHit,
  threadWithoutCallMarks,
  timeHeader,
  timeline,
  useBotChat,
  viewerOf,
  type BotState,
  type Receipt,
  type StagedFile,
  type TimelineEntry,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot, type BotFaceState } from "@novogent/tokens";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  lazy,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from "react";
import { toast } from "sonner";

import { useBotRights } from "@/components/bot-page/rights";
import { ConnectCard } from "@/components/connections/connect-card";
import type { FacePlay } from "@/components/bot-face";
import { useChatVoice } from "@/components/call/chat-voice";
import { PausedNotice } from "@/components/company/pause";
import { useWarmPickerOptions } from "@/components/model/use-picker-options";
import { useOnline, useWide } from "@/components/shell/browser";
import { useBotMachines } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";
import { TopicAudience } from "@/components/group/audience";
import { OwnTopicReaders } from "@/components/group/readers-choice";
import { useRefreshTopics } from "@novogent/core/queries";
import {
  useAudience,
  useBranchTopic,
  useStartTopic,
  useTopic,
} from "@/components/topics/use-topics";
import { authClient } from "@/lib/auth-client";
import { useSentFrom } from "@/lib/sent-from";
import { useDraft } from "@/lib/use-draft";
import { client, orpc } from "@/utils/orpc";

import "./chat.css";
import { AskCard } from "./ask-card";
import { BranchContext } from "./branch";
import { ChatBar } from "./chat-bar";
import { Composer, type ComposerHandle, type SendWay } from "./composer";
import { shortName } from "./composer-parts";
import { AskFirstChip, AskFirstItems, ConnectionsItem, useConnectionsNote } from "./composer-tools";
import { ContextMeter } from "./context-meter";
import { FindBar } from "./find-bar";
import { ChatHeader } from "./header";
import { HelperCards } from "./helpers";
import { LatestButton } from "./latest-button";
import { FailureCard } from "./failure-card";
import {
  AsideCard,
  BudgetNote,
  ConnectionLine,
  ErrorNote,
  QuietNote,
  RunningCommands,
} from "./notes";
import { PinsProvider, useChatPins } from "./pins";
import { PreviewProvider } from "./preview-card";
import { BotGone, CantOpen, ChatSkeleton, EmptyChat } from "./states";
import { Thread } from "./thread";
import { copyText } from "./use-copy";
import { useFollowEnd } from "./use-follow-end";
import { useQuotes } from "./quotes";
import { useShowRow } from "./use-show-row";
import { usePaneId } from "./pane";
import { PanelFileContext, panelFileName, type PanelFile, type PanelItem } from "./panel-file";
import { ChatRunsContext, PanelRunContext, type PanelRun } from "./panel-run";
import { useChatPanel, type PanelTab } from "./panel-state";
import { snapshotKeys, SnapshotsContext, type Snapshots } from "./restore";
import { ChatTray } from "./chat-tray";
import { useChatWords } from "./words";

// Sheets a person opens now and then load on first use, so the chat itself starts lighter.
const ModelSheet = lazy(() =>
  import("@/components/model/model-sheet").then((module) => ({ default: module.ModelSheet })),
);
const ChatPanel = lazy(() =>
  import("./chat-panel").then((module) => ({ default: module.ChatPanel })),
);
const ChatDrawer = lazy(() =>
  import("./chat-panel").then((module) => ({ default: module.ChatDrawer })),
);
const PictureLightbox = lazy(() =>
  import("./panel-reader").then((module) => ({ default: module.PictureLightbox })),
);
const ExportSheet = lazy(() =>
  import("./export").then((module) => ({ default: module.ExportSheet })),
);

/**
 * Entries a long chat draws at first, and how many more each "Earlier" adds before reading older
 * pages: about ten phone screens, so opening a chat draws what can be read rather than its history.
 */
const WINDOW = 40;

/**
 * A Bot's chat, its Bot Chat or one of its topics: the conversation, its live work, what it waits
 * on, and the composer, under the header that names the Bot and holds its tools.
 */
export function ChatScreen({
  botId,
  topic = null,
  initialText,
  pane,
  onOpenBeside,
  openAt,
  onOpened,
}: {
  botId: string;
  /** The open topic; the Bot Chat when null. */
  topic?: string | null;
  /** Text a link brought, put in the composer in place of the saved draft. */
  initialText?: string;
  /** A stored row to open the chat at (a notification's reply), shown once the history is read. */
  openAt?: number;
  /** Called once the chat went to `openAt`, so the address can drop it. */
  onOpened?: () => void;
  /**
   * Set while several chats sit side by side: only the active one answers the page's keys, and
   * every one but the first has a close button.
   */
  pane?: { active: boolean; onClose?: () => void };
  /** Offers to open another chat beside this one, while there is room for one more. */
  onOpenBeside?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { step: stepWords } = useChatWords();
  const dockId = usePaneId("chat-dock");
  const queryClient = useQueryClient();
  const wide = useWide();
  const online = useOnline();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  useWarmPickerOptions(botId);
  const { roster, lookout: lookoutChoice } = useShell();
  const machine = useBotMachines().get(botId);
  const bot =
    roster.rows.find((row) => row.id === botId)?.bot ??
    bots.data?.find((each) => each.id === botId);
  const offline = bot?.machine?.state === "offline";
  const name = bot?.name ?? botId;
  const hue = hueForBot(bot ?? { id: botId });
  const at = useMemo(() => (topic ? { botId, topic } : { botId }), [botId, topic]);
  const draftKey = topic ? `${botId}/${topic}` : botId;
  // Wide and alone, the panel docks beside the chat; beside another chat or on a phone it is a drawer.
  const docked = wide && !pane;
  const [panel, setPanel] = useChatPanel();
  // A drawer is never kept: a topic or another chat it leads to opens without it.
  const [drawerAt, setDrawerAt] = useState<{ chat: string; tab: PanelTab } | null>(null);
  const drawer = drawerAt?.chat === draftKey ? drawerAt.tab : null;
  const setDrawer = useCallback(
    (tab: PanelTab) => setDrawerAt({ chat: draftKey, tab }),
    [draftKey],
  );
  const openPanel = useCallback(
    (tab: PanelTab) => (docked ? setPanel(tab) : setDrawer(tab)),
    [docked, setPanel, setDrawer],
  );
  // The file the panel reads belongs to the chat it was opened from; focus goes back to what opened
  // it. A closed panel opens on Work, which lists what the Bot handed over.
  const [panelFile, setPanelFile] = useState<{
    chat: string;
    file: PanelItem;
    from: HTMLElement | null;
  } | null>(null);
  const openFile = panelFile?.chat === draftKey ? panelFile : null;
  // A routine run opens over the panel's tab the same way, in place of a file.
  const [panelRun, setPanelRun] = useState<{
    chat: string;
    run: PanelRun;
    from: HTMLElement | null;
  } | null>(null);
  const openRun = panelRun?.chat === draftKey ? panelRun : null;
  // A picture opens in the lightbox on every device; the panel reads every other file.
  const [picture, setPicture] = useState<{ chat: string; file: PanelFile } | null>(null);
  // The lookout note the person put in the message box, kept to the chat it was taken in; it goes
  // with the message while the box still opens with its quote.
  const [carriedAt, setCarriedAt] = useState<{ chat: string; id: string } | null>(null);
  const showFile = useCallback(
    (file: PanelItem | null) => {
      if (file === null) return setPanelFile(null);
      if (file.kind !== "app" && viewerOf(panelFileName(file)) === "image")
        return setPicture({ chat: draftKey, file });
      const from = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setPanelRun(null);
      setPanelFile({ chat: draftKey, file, from });
      if (drawer === null && (!docked || panel === null)) openPanel("work");
    },
    [draftKey, drawer, docked, panel, openPanel],
  );
  const showRun = useCallback(
    (run: PanelRun | null) => {
      if (run === null) return setPanelRun(null);
      const from = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setPanelFile(null);
      setPanelRun({ chat: draftKey, run, from });
      if (drawer === null && (!docked || panel === null)) openPanel("work");
    },
    [draftKey, drawer, docked, panel, openPanel],
  );
  const closeDrawer = useCallback(() => {
    setDrawerAt(null);
    setPanelFile(null);
    setPanelRun(null);
  }, []);
  const startTopic = useStartTopic(botId);
  const topicTitle = useTopic(botId, topic)?.title ?? null;
  const branch = useBranchTopic(botId, topic);

  const refreshTopics = useRefreshTopics();
  const onEvent = useCallback(
    (event: ChatEvent) => {
      // The lists put the topic active last on top, so it moves up as its turn starts.
      if (topic && (event.type === "turn.start" || event.type === "turn.end"))
        void refreshTopics(botId);
      if (event.type === "notice") {
        const id = `hermes-notice:${event.key}`;
        const show =
          event.level === "error" ? toast.error : event.level === "warning" ? toast.warning : toast;
        show(event.text, { id, ...(event.ttlMs ? { duration: event.ttlMs } : {}) });
      } else if (event.type === "notice.clear") {
        toast.dismiss(`hermes-notice:${event.key}`);
      } else if (event.type === "turn.end" || event.type === "step.end") {
        void queryClient.invalidateQueries({
          queryKey: orpc.bots.processes.key({ input: at }),
        });
        if (event.type === "turn.end")
          void queryClient.invalidateQueries({
            queryKey: orpc.checkpoints.list.key({ input: at }),
          });
      } else if (event.type === "refresh") {
        // A restore made from another app took a reply out of the history and left its record.
        for (const queryKey of snapshotKeys()) void queryClient.invalidateQueries({ queryKey });
      } else if (event.type === "info" && event.askFirst !== undefined) {
        void queryClient.invalidateQueries({
          queryKey: orpc.bots.askFirst.key({ input: at }),
        });
      }
    },
    [queryClient, at, botId, topic, refreshTopics],
  );
  // Several people may share the chat: their messages carry their names, and only the reader's own
  // can be edited, taken back or sent again.
  const user = authClient.useSession().data?.user;
  const reader = useMemo(
    () => (user ? readerOf({ id: user.id, name: user.name }) : null),
    [user?.id, user?.name],
  );
  const audience = useAudience(botId, topic);
  const sentFrom = useSentFrom();
  const chat = useBotChat({
    client,
    botId,
    topic,
    onEvent,
    reader,
    audience: audience?.revision ?? null,
    onAudienceChanged: () => void refreshTopics(botId),
    sentFrom,
  });
  // The pause and the budgets as the server keeps them win over a refused send, so a company or a
  // Bot let work again since shows no stop; before they load, the refusal names what held it.
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  const paused = budget.data ? budget.data.paused !== null : chat.error === "paused";
  const stoppedBy = budget.data
    ? (budget.data.bots.find((each) => each.botId === botId)?.stoppedBy ?? null)
    : chat.error === "budget_bot"
      ? "bot"
      : chat.error === "budget_team"
        ? "team"
        : chat.error === "budget_company"
          ? "company"
          : chat.error === "budget_plan"
            ? "plan"
            : null;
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
  const entries = useMemo(
    () => threadWithoutCallMarks(timeline(chat, chatRuns, restores)),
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
  // The thread draws from deferred copies, in slices between other work: a long chat opening, or a
  // change every turn reads, never holds the page still while it redraws.
  const drawn = useDeferredValue(entries);

  const { text: draft, setText: setDraft, quotes, setQuotes } = useDraft(draftKey, initialText);
  const carried = carriedAt?.chat === draftKey && splitNoteQuote(draft) ? carriedAt : null;

  /** A stored message (`rowId`) or a queued one (`queued`, its pending id) being edited. */
  const [editing, setEditing] = useState<
    { rowId: number; before: string } | { queued: string; before: string } | null
  >(null);
  const [finding, setFinding] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [modelQuery, setModelQuery] = useState("");
  const openModel = useCallback((query = "") => {
    setModelQuery(query);
    setModelOpen(true);
  }, []);
  // A sheet's code loads the first time it opens and stays, so closing it can animate.
  const [modelUsed, setModelUsed] = useState(false);
  useEffect(() => {
    if (modelOpen) setModelUsed(true);
  }, [modelOpen]);
  // Null until the export sheet first opens.
  const [exporting, setExporting] = useState<boolean | null>(null);
  const [dragging, setDragging] = useState(false);
  const composer = useRef<ComposerHandle>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const pins = useChatPins(botId, topic);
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
    [botId, at, name, paths, turnsDone, chat.audience],
  );
  const askFirst = useQuery({
    ...orpc.bots.askFirst.queryOptions({ input: at }),
    enabled: chat.loaded,
    retry: false,
    meta: { ownErrorState: true },
  });
  const { may } = useBotRights(botId);
  const manages = may("manage");
  // Only someone who manages the Bot lets it stop asking, so anyone else sees the choice once it is
  // off, to turn asking back on.
  const askFirstShown = askFirst.data === "on" && !manages ? null : (askFirst.data ?? null);
  const processes = useQuery({
    ...orpc.bots.processes.queryOptions({ input: at }),
    enabled: chat.connected,
    refetchInterval: chat.turn ? 5_000 : 20_000,
    retry: false,
    meta: { ownErrorState: true },
  });
  const connections = useConnectionsNote(botId);
  const talks = may("message");
  const commands = useQuery({
    ...orpc.bots.commands.queryOptions({ input: at }),
    enabled: chat.loaded,
    staleTime: 5 * 60_000,
    retry: false,
    meta: { ownErrorState: true },
  });

  const busy = chat.turn !== null || chat.state === "thinking" || chat.state === "working";
  const snapshots = useMemo<Snapshots>(
    () => ({
      botId,
      topic: topic ?? null,
      enabled: snapshotList.data?.enabled ?? null,
      byReply: snapshotList.data
        ? replyCheckpoints(entries, snapshotList.data.checkpoints)
        : new Map(),
      running: busy,
    }),
    [botId, topic, snapshotList.data, entries, busy],
  );
  // How its face takes a reaction the person gives it.
  const [playing, setPlaying] = useState<FacePlay | null>(null);
  const faceState = useFaceState(
    chat.state,
    draft.length > 0,
    !offline && (chat.connected || !chat.loaded),
  );
  const liveStep = useMemo(() => {
    const steps = chat.turn ? Object.values(chat.turn.steps) : [];
    return steps.reverse().find((step) => step.status === "running");
  }, [chat.turn]);
  const status =
    faceState === "working" && liveStep
      ? (() => {
          const { words, detail } = stepWords(liveStep, "running");
          return [words, detail].filter(Boolean).join(" · ");
        })()
      : faceState === "idle" || faceState === "typing"
        ? (bot?.description ?? "")
        : t(`botState.${faceState}`);
  const voice = useChatVoice({
    botId,
    topic,
    name,
    hue,
    chat,
    entries,
    draft,
    composer,
    activity: faceState === "working" && liveStep ? status : null,
    wide,
  });

  const helpers = useMemo(() => Object.values(chat.helpers), [chat.helpers]);
  const editableRow = useMemo(() => lastUserRow(entries), [entries]);

  // Long chats draw a window near the end; "Earlier" widens it, then reads older pages. The window
  // keeps the entry it starts at, so a message arriving at the end never drops one above the reader.
  const [top, setTop] = useState<string | null>(null);
  const [everything, setEverything] = useState(false);
  const anchored = top === null ? -1 : drawn.findIndex((entry) => entry.id === top);
  const from = everything ? 0 : anchored >= 0 ? anchored : Math.max(0, drawn.length - WINDOW);
  const firstDrawn = drawn[from]?.id ?? null;
  useEffect(() => {
    if (!everything && firstDrawn !== null && firstDrawn !== top) setTop(firstDrawn);
  }, [everything, firstDrawn, top]);
  const onEarlier = useCallback(() => {
    const earlier = drawn[Math.max(0, from - WINDOW)];
    if (from > 0 && earlier) setTop(earlier.id);
    else void chat.loadOlder().catch(() => toast.error(t("chat.cantOpen.body")));
  }, [from, drawn, chat, t]);
  const showInChat = useShowRow({ scroller, drawn, from, widenTo: setTop, loadTo: chat.loadTo });
  const showRow = useCallback(
    (rowId: number) => {
      setDrawerAt(null);
      showInChat(rowId);
    },
    [showInChat],
  );
  useEffect(() => {
    if (openAt === undefined || !chat.loaded) return;
    showInChat(openAt);
    onOpened?.();
  }, [openAt, chat.loaded, showInChat, onOpened]);

  // Stick to the end while the reader is there; otherwise offer "Latest".
  const { atEnd, scrolled, onScroll, toEnd, stick } = useFollowEnd(scroller);
  const sentCount = chat.pending.length;
  useEffect(() => {
    if (sentCount > 0) {
      stick();
      toEnd();
    }
  }, [sentCount, stick, toEnd]);

  // Find in chat.
  const [findQuery, setFindQuery] = useState("");
  const [findIndex, setFindIndex] = useState(-1);
  const [findTotal, setFindTotal] = useState(0);
  const findRanges = useRef<Range[]>([]);
  const openFind = useCallback(() => {
    setFinding(true);
    setEverything(true);
    void chat.loadAll().catch(() => undefined);
  }, [chat]);
  const closeFind = useCallback(() => {
    setFinding(false);
    setFindQuery("");
    clearHighlights();
    composer.current?.focus();
  }, []);
  useEffect(() => {
    if (!finding) return;
    const ranges = rangesFor(scroller.current, findQuery);
    findRanges.current = ranges;
    setFindTotal(ranges.length);
    const reading = readingIndex(scroller.current, ranges);
    const start = startHit(
      ranges.map((_range, index) => ({ entryId: String(index), index: 0 })),
      ranges.map((_range, index) => String(index)),
      reading === null ? null : String(reading),
    );
    setFindIndex(start);
    paint(ranges, start);
    // Re-run when the drawn entries change (older pages arriving while find is open).
  }, [finding, findQuery, drawn.length]);
  const stepFind = (direction: "previous" | "next") => {
    const next = stepHit(findRanges.current.length, findIndex, direction);
    setFindIndex(next);
    paint(findRanges.current, next);
  };

  // Callbacks the thread's memoized rows take are kept stable, so a streaming reply redraws only itself.
  const { asks, respond: answerAsk, react, retry, withdraw, setAskFirst: switchAskFirst } = chat;
  const respond = useCallback(
    async (askId: string, answer: AskAnswer, receipt: Receipt) => {
      const ask = asks.find((each) => each.id === askId);
      if (!ask) return;
      await answerAsk(ask, answer, receipt);
    },
    [asks, answerAsk],
  );
  const setAskFirst = useCallback(
    (on: boolean) => {
      switchAskFirst(on).then(
        () => {
          void askFirst.refetch();
          if (!on) {
            toast(t("asks.stopAsking.done", { name }), {
              action: { label: t("asks.stopAsking.resume"), onClick: () => setAskFirst(true) },
            });
          }
        },
        () => toast.error(t("asks.stopAsking.failed")),
      );
    },
    [switchAskFirst, askFirst, t, name],
  );
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const focusComposer = useCallback(() => composer.current?.focus(), []);
  const quoting = useQuotes({
    thread: scroller,
    quotes,
    onQuotes: setQuotes,
    wide,
    focus: focusComposer,
    onAsk: (asked, question) => {
      toEnd(true);
      chat
        .aside(withQuotes([asked], question))
        .catch(() => toast.error(t("chat.quotes.askFailed")));
    },
    mic: voice.dictateInto,
  });
  const quote = quoting.add;
  const ctx = useMemo(
    () => ({
      botId,
      hue,
      botName: name,
      receipts: chat.receipts,
      kept: chat.kept,
      onRespond: respond,
      ...(askFirstShown === "on" ? { onStopAsking: () => setAskFirst(false) } : {}),
      onReact: (reaction: string | null, rowId: number) => {
        if (reaction) setPlaying({ expression: reactionExpression(reaction) });
        return react(reaction, rowId);
      },
      onQuote: quote,
      replyActions: voice.readAloud,
    }),
    [
      botId,
      hue,
      name,
      chat.receipts,
      chat.kept,
      respond,
      askFirstShown,
      setAskFirst,
      react,
      quote,
      voice.readAloud,
    ],
  );
  const drawnCtx = useDeferredValue(ctx);
  const onEdit = useCallback((entry: Extract<TimelineEntry, { kind: "user" }>) => {
    if (entry.rowId === null) return;
    setEditing({ rowId: entry.rowId, before: draftRef.current });
    composer.current?.setText(entry.text);
  }, []);
  const onRetry = useCallback((id: string) => void retry(id), [retry]);
  const onTakeBack = useCallback(
    (id: string) => {
      withdraw(id).then(
        (text) => {
          if (text === null) toast(t("chat.queueStarted"));
          else composer.current?.setText(text);
        },
        () => toast.error(t("chat.takeBackFailed")),
      );
    },
    [withdraw, t],
  );
  const { editQueued, sendQueuedNow } = chat;
  const onQueued = useCallback(
    (id: string, change: "edit" | "now") => {
      if (change === "edit") {
        const message = chat.pending.find((each) => each.id === id);
        if (!message) return;
        setEditing({ queued: id, before: draftRef.current });
        composer.current?.setText(message.text);
        return;
      }
      sendQueuedNow(id).then(
        (taken) => {
          if (!taken) toast(t("chat.queueStarted"));
        },
        () => toast.error(t("chat.queueChangeFailed")),
      );
    },
    [chat.pending, sendQueuedNow, t],
  );

  const submit = useCallback(
    (text: string, files: StagedFile[], how?: SendWay) => {
      const trimmed = text.trim();
      if (editing && "queued" in editing) {
        const { queued, before } = editing;
        setEditing(null);
        setDraft(before);
        editQueued(queued, trimmed).then(
          (taken) => {
            if (taken) return;
            toast(t("chat.editStarted"));
            setDraft(trimmed);
          },
          () => {
            toast.error(t("chat.queueChangeFailed"));
            setEditing({ queued, before });
            setDraft(trimmed);
          },
        );
        return;
      }
      if (editing) {
        const { rowId, before } = editing;
        setEditing(null);
        setDraft(before);
        chat.resend(rowId, trimmed).catch(() => {
          toast.error(t("chat.composer.editFailed"));
          setEditing({ rowId, before });
          setDraft(trimmed);
        });
        return;
      }
      // What was quoted goes with the words, and comes back with them when they did not go out.
      const clear = () => {
        setDraft("");
        setQuotes(() => []);
      };
      const restore = () => {
        setDraft(trimmed);
        setQuotes(() => quotes);
      };
      const background = (request: string, staged: StagedFile[] = []) => {
        clear();
        chat.background(withQuotes(quotes, request), staged).catch(() => {
          toast.error(t("chat.backgroundFailed"));
          restore();
        });
      };
      if (how === "background") {
        background(trimmed, files);
        return;
      }
      const slash = files.length === 0 ? parseSlash(trimmed) : null;
      const known =
        slash &&
        (slash.name === "goal" ||
          slash.name === "btw" ||
          slash.name === "background" ||
          slash.name === "bg" ||
          slash.name === "stop" ||
          slash.name === "model" ||
          commands.data?.some((c) => c.name === slash.name));
      if (slash && known) {
        const takesText = ["goal", "btw", "background", "bg"].includes(slash.name);
        if (takesText && !slash.arg) {
          toast(t("chat.commands.needsText", { name: slash.name }));
          return;
        }
        if (slash.name === "model" && !manages) {
          toast(t("botPage.notGiven.title", { name }), {
            description: t("botPage.notGiven.body"),
          });
          return;
        }
        setDraft("");
        if (slash.name === "stop") {
          void chat.stop();
        } else if (slash.name === "model") {
          openModel(slash.arg);
        } else if (slash.name === "background" || slash.name === "bg") {
          background(slash.arg);
        } else if (slash.name === "btw") {
          clear();
          chat.aside(withQuotes(quotes, slash.arg)).catch(() => {
            toast.error(t("chat.commands.failed", { name: slash.name }));
            restore();
          });
        } else {
          chat.command(slash.name, slash.arg).then(
            (result) => {
              if (result.action === "send") void chat.send(result.text);
              else if (result.action === "prefill") composer.current?.setText(result.text);
            },
            () => {
              toast.error(t("chat.commands.failed", { name: slash.name }));
              setDraft(trimmed);
            },
          );
        }
        return;
      }
      if (slash && UNAVAILABLE_COMMANDS.has(slash.name)) {
        toast(t("chat.commands.unavailable", { name: slash.name }));
        return;
      }
      clear();
      stick();
      setCarriedAt(null);
      // A carried note is read from the start of the message, so the quotes come after it.
      const whole = carried
        ? [trimmed, withQuotes(quotes, "")].filter(Boolean).join("\n\n")
        : withQuotes(quotes, trimmed);
      void chat.send(whole, files, {
        ...(how ? { how } : {}),
        ...(carried ? { note: carried.id } : {}),
      });
    },
    [
      editing,
      chat,
      editQueued,
      commands.data,
      setDraft,
      quotes,
      setQuotes,
      t,
      openModel,
      manages,
      name,
      stick,
      botId,
      topic,
      carried,
    ],
  );

  const transcript = useCallback(() => {
    const words = {
      title: t("chat.menu.title", { name }),
      you: t("chat.you"),
      bot: name,
      when: (at: number) => {
        const { day, time } = timeHeader(at, Date.now(), i18n.language, {
          today: t("chat.today"),
          yesterday: t("chat.yesterday"),
        });
        return `${day} ${time}`;
      },
      attachment: (file: string) => t("chat.menu.attached", { name: file }),
    };
    return { title: words.title, text: chatMarkdown(entries, words) };
  }, [entries, name, t, i18n.language]);

  // Keyboard: Esc closes the top layer before it stops a reply; ⌘/Ctrl+F finds; typing goes to the composer.
  const keysHere = !pane || pane.active;
  useEffect(() => {
    if (!keysHere) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const layer = document.querySelector("dialog[open], [role='menu'], [role='listbox']");
      if (event.key === "Escape") {
        if (layer || finding) return;
        if (editing) {
          event.preventDefault();
          setEditing(null);
        } else if (busy) {
          event.preventDefault();
          void chat.stop();
        }
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f" && !finding) {
        event.preventDefault();
        openFind();
        return;
      }
      const target = document.activeElement;
      const idle = !target || target === document.body || target === scroller.current;
      if (
        idle &&
        !layer &&
        event.key.length === 1 &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      ) {
        composer.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keysHere, finding, editing, busy, chat, openFind]);

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    composer.current?.addFiles([...event.dataTransfer.files]);
  };

  if (chat.gone || (bots.isSuccess && !bot)) return <BotGone botId={botId} />;

  const lastUser = [...entries]
    .reverse()
    .find((entry): entry is Extract<TimelineEntry, { kind: "user" }> => entry.kind === "user");
  const empty = chat.loaded && entries.length === 0;
  // Bones stay until the first draw of a loaded history lands, so the screen never goes blank.
  const drawing = chat.loaded && drawn.length === 0 && entries.length > 0;
  const backgroundHelpers = helpers.filter(
    (helper) => !chat.turn || helper.turnAt !== chat.turn.startedAt,
  );
  const turnHelpers = helpers.filter(
    (helper) => chat.turn && helper.turnAt === chat.turn.startedAt,
  );

  const panelProps = {
    botId,
    topic,
    name,
    busy,
    info: chat.info,
    askFirst: askFirst.data ?? null,
    onNewTopic: startTopic,
    pins: pins.pins,
    pinsFailed: pins.failed,
    onShowPin: showRow,
    onUnpin: (pin: ChatPin) => void pins.unpin(pin),
    entries: drawn,
    file: openFile?.file ?? null,
    from: openFile?.from ?? openRun?.from ?? null,
    onFile: showFile,
    run: openRun?.run ?? null,
    onRun: showRun,
    preview: previewChat,
    version: turnsDone,
  };
  const screen = (
    <div
      className="relative flex h-pane bg-bg"
      onDragEnter={(event) => {
        if (event.dataTransfer.types.includes("Files")) setDragging(true);
      }}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) event.preventDefault();
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <div className="relative flex min-w-0 flex-1 flex-col">
        <h1 className="sr-only">{t("chat.heading", { name })}</h1>
        {finding ? (
          <FindBar
            query={findQuery}
            onQuery={setFindQuery}
            current={findIndex}
            total={findTotal}
            onStep={stepFind}
            onClose={closeFind}
          />
        ) : (
          <ChatHeader
            botId={botId}
            hue={hue}
            name={machine?.botName ?? name}
            faceState={faceState}
            playing={playing}
            status={machine?.status ?? status}
            wide={wide}
            showBack={!wide}
            scrolled={scrolled}
            topic={topic ?? null}
            goal={chat.goal}
            loop={chat.loop}
            askFirst={askFirstShown}
            thinking={chat.info.thinking}
            onControl={chat.control}
            onAskFirst={setAskFirst}
            onChangeModel={manages ? () => openModel() : undefined}
            onFind={openFind}
            onPins={() => openPanel("pins")}
            pinCount={pins.pins.length}
            onCopy={() => {
              void copyText(transcript().text).then((ok) => ok && toast(t("chat.menu.copied")));
            }}
            onExport={() => setExporting(true)}
            onShare={
              typeof navigator !== "undefined" && "share" in navigator
                ? () => {
                    const { title, text } = transcript();
                    void navigator.share({ title, text }).catch(() => undefined);
                  }
                : null
            }
            onInfo={() => openPanel("info")}
            details={docked ? { tab: panel, onTab: setPanel } : undefined}
            onOpenBeside={onOpenBeside}
            onClose={pane?.onClose}
            actions={voice.callButton}
          />
        )}

        <div
          ref={scroller}
          role="log"
          aria-label={t("chat.messages")}
          aria-busy={(!chat.loaded && !offline && !chat.historyFailed) || drawing || undefined}
          tabIndex={0}
          onScroll={onScroll}
          className="relative flex-1 overflow-x-hidden overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus-ring"
        >
          <div className="mx-auto max-w-184 px-4 pt-6 pb-10 sm:px-6">
            {!chat.loaded || drawing ? (
              chat.historyFailed || offline ? (
                <CantOpen
                  botId={botId}
                  hue={hue}
                  detail={machine?.status}
                  onRetry={() => {
                    if (offline) roster.retry();
                    chat.retryHistory();
                  }}
                />
              ) : (
                <ChatSkeleton />
              )
            ) : empty ? (
              <EmptyChat
                botId={botId}
                hue={hue}
                name={name}
                role={bot?.description}
                settingUp={bot?.settingUp === true}
                onStarter={(text) => composer.current?.setText(text)}
              />
            ) : (
              <PinsProvider value={pins.value}>
                <PreviewProvider value={previewChat}>
                  <Thread
                    entries={drawn}
                    ctx={drawnCtx}
                    editableRow={busy ? null : editableRow}
                    reader={reader}
                    editingRow={editing && "rowId" in editing ? editing.rowId : null}
                    onEdit={onEdit}
                    onRetry={onRetry}
                    onTakeBack={onTakeBack}
                    onQueued={onQueued}
                    from={from}
                    hasEarlier={from > 0 || chat.cursor !== null}
                    loadingEarlier={chat.loadingOlder}
                    onEarlier={onEarlier}
                    spoken={voice.spoken}
                  />
                </PreviewProvider>
              </PinsProvider>
            )}
            <div className="mt-6 flex flex-col gap-3 empty:hidden">
              {turnHelpers.length ? (
                <HelperCards helpers={turnHelpers} onStop={chat.stopHelper} />
              ) : null}
              {backgroundHelpers.some((h) => h.status === "running" || h.status === "queued") ? (
                <HelperCards helpers={backgroundHelpers} onStop={chat.stopHelper} />
              ) : null}
              {chat.ended?.status === "interrupted" && !chat.ended.quiet && !chat.turn ? (
                <QuietNote>{t("chat.stopped")}</QuietNote>
              ) : null}
              {chat.ended?.status === "error" && !chat.turn ? (
                <FailureCard
                  botId={botId}
                  topic={topic}
                  name={name}
                  error={chat.ended.error}
                  failure={chat.ended.failure}
                  onModel={() => openModel()}
                  {...(lastUser?.text && !bySomeoneElse(lastUser.author, reader)
                    ? { onRetry: () => void chat.send(lastUser.text) }
                    : {})}
                />
              ) : null}
              {paused ? (
                <PausedNotice />
              ) : stoppedBy ? (
                <BudgetNote by={stoppedBy} name={name} />
              ) : chat.error === "send_failed" ? (
                <ErrorNote text={t("chat.sendFailed")} />
              ) : chat.error === "not_taken" ? (
                <ErrorNote text={t("chat.notTaken", { name })} />
              ) : chat.error === "audience_changed" ? (
                <ErrorNote text={t("groups.people.changed")} />
              ) : chat.error === "not_kept_apart" ? (
                <ErrorNote text={t("chat.notKeptApart", { name })} />
              ) : chat.error === "other_computer" ? (
                <ErrorNote text={t("chat.otherComputer", { name })} />
              ) : chat.error && chat.error !== "paused" && !chat.error.startsWith("budget_") ? (
                <ErrorNote text={t("chat.failed", { name })} detail={chat.error} />
              ) : null}
              {looseAsks(chat).map((ask) => (
                <AskCard
                  key={ask.id}
                  ask={ask}
                  botId={botId}
                  hue={hue}
                  botName={name}
                  onRespond={(answer, receipt) => respond(ask.id, answer, receipt)}
                />
              ))}
              {looseConnections(chat).map((operation) => (
                <ConnectCard
                  key={operation.id}
                  botId={botId}
                  name={name}
                  hue={hue}
                  operation={operation}
                />
              ))}
              {chat.asides.map((aside) => (
                <AsideCard
                  key={aside.id}
                  aside={aside}
                  botId={botId}
                  onDismiss={() => chat.dismissAside(aside.id)}
                />
              ))}
            </div>
          </div>
        </div>

        {quoting.surface}

        {/* The composer stands 24 px over the bottom: 32 px in from a wide panel's sides, 16 from a
            phone's, whose bar (`ChatBar`) stands under it. */}
        <div
          className={cn(
            "relative shrink-0",
            wide
              ? "px-8 pt-2 pb-6"
              : "px-4 pb-[max(env(safe-area-inset-bottom),1.5rem)] has-[[data-chat-bar]]:pb-[max(env(safe-area-inset-bottom),0.5rem)]",
          )}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 -top-8 h-8 bg-gradient-to-t from-bg/30 to-transparent"
          />
          <div id={dockId} className="relative mx-auto flex max-w-184 flex-col gap-2">
            {!atEnd ? <LatestButton onClick={() => toEnd(true)} /> : null}
            {(!chat.connected && chat.loaded) || !online ? (
              <ConnectionLine online={online} />
            ) : null}
            {processes.data?.length ? (
              <RunningCommands
                processes={processes.data}
                onStop={(id) =>
                  client.bots
                    .stopProcess({ ...at, processId: id })
                    .then(() => void processes.refetch())
                }
              />
            ) : null}
            <ChatTray
              key={botId}
              botId={botId}
              main={bot?.isDefault === true}
              lookout={{
                note: lookoutChoice.on ? chat.lookout : null,
                carrying: carried !== null,
                botName: name,
                open: chat.openNote,
                explain: chat.explainNote,
                answer: (answer) => void chat.answerNote(answer),
                ask: () => {
                  const note = chat.lookout;
                  if (!note || draft.trim()) return false;
                  composer.current?.setText(
                    noteQuote(note, {
                      intro: t("chat.lookout.quoteIntro"),
                      tag: t(`chat.lookout.${note.tag}`),
                    }),
                  );
                  setCarriedAt({ chat: draftKey, id: note.id });
                  return true;
                },
                turnOff: () => {
                  void chat.answerNote("dismissed");
                  lookoutChoice.set(false);
                },
              }}
            />
            {topic && audience ? (
              <TopicAudience
                botId={botId}
                topic={topic}
                audience={audience}
                onChanged={() => void refreshTopics(botId)}
              />
            ) : topic && empty ? (
              <OwnTopicReaders botId={botId} topic={topic} keep={draft.trim() !== ""} />
            ) : null}
            <Composer
              ref={composer}
              layout={wide ? "stacked" : "pill"}
              botName={name}
              {...(topicTitle
                ? { placeholder: t("topics.placeholder", { name: shortName(topicTitle) }) }
                : {})}
              draft={draft}
              onDraft={setDraft}
              quotes={quoting.strip}
              busy={busy}
              working={busy}
              editing={editing !== null}
              onStopEditing={() => {
                const before = editing?.before ?? "";
                setEditing(null);
                setDraft(before);
              }}
              commands={commands.data ?? []}
              {...(chat.info.busyInput ? { busyInput: chat.info.busyInput } : {})}
              upload={chat.upload}
              onSubmit={submit}
              onStop={() => void chat.stop()}
              addItems={
                <>
                  {connections ? <ConnectionsItem botId={botId} label={connections.label} /> : null}
                  <AskFirstItems state={askFirstShown} name={name} onChange={setAskFirst} />
                </>
              }
              addDot={connections?.waiting ?? false}
              chips={<AskFirstChip state={askFirstShown} name={name} onChange={setAskFirst} />}
              chipsDot={askFirstShown !== null && askFirstShown !== "on"}
              meter={
                <ContextMeter
                  botId={botId}
                  topic={topic}
                  name={name}
                  busy={busy}
                  info={chat.info}
                  onNewTopic={startTopic}
                />
              }
              accessory={voice.dictation}
            />
            {wide ? null : (
              <ChatBar
                botId={botId}
                botName={machine?.botName ?? name}
                hue={hue}
                topic={topic}
                onPanel={setDrawer}
              />
            )}
          </div>
        </div>
      </div>
      {docked && panel ? (
        <Suspense fallback={null}>
          <ChatPanel
            tab={panel}
            onTab={setPanel}
            onClose={() => setPanel(null)}
            onChangeModel={manages ? () => openModel() : undefined}
            {...panelProps}
          />
        </Suspense>
      ) : null}
      {drawer ? (
        <Suspense fallback={null}>
          <ChatDrawer
            tab={drawer}
            onTab={setDrawer}
            onClose={closeDrawer}
            onChangeModel={
              manages
                ? () => {
                    closeDrawer();
                    openModel();
                  }
                : undefined
            }
            {...panelProps}
          />
        </Suspense>
      ) : null}

      {voice.surface}
      {dragging ? (
        <div className="pointer-events-none absolute inset-2 z-20 grid place-items-center rounded-3xl bg-accent-soft ring-2 ring-focus-ring ring-inset">
          <p className="rounded-full bg-elevated px-5 py-2.5 text-subhead font-medium shadow-float">
            {t("chat.composer.dropTo", { name })}
          </p>
        </div>
      ) : null}
      {picture?.chat === draftKey ? (
        <Suspense fallback={null}>
          <PictureLightbox botId={botId} file={picture.file} onClose={() => setPicture(null)} />
        </Suspense>
      ) : null}
      {exporting !== null ? (
        <Suspense fallback={null}>
          <ExportSheet
            open={exporting}
            onOpenChange={setExporting}
            botId={botId}
            topic={topic}
            name={name}
          />
        </Suspense>
      ) : null}
      {modelUsed ? (
        <Suspense fallback={null}>
          <ModelSheet
            open={modelOpen}
            onOpenChange={setModelOpen}
            bot={{ id: botId, name, hue }}
            query={modelQuery}
          />
        </Suspense>
      ) : null}
    </div>
  );
  return (
    <PanelFileContext.Provider value={showFile}>
      <PanelRunContext.Provider value={showRun}>
        <ChatRunsContext.Provider value={chatRuns}>
          <SnapshotsContext.Provider value={snapshots}>
            <BranchContext.Provider value={talks ? branch : null}>{screen}</BranchContext.Provider>
          </SnapshotsContext.Provider>
        </ChatRunsContext.Provider>
      </PanelRunContext.Provider>
    </PanelFileContext.Provider>
  );
}

/** The header face: the chat's state, "done" for 1.6 s after a turn, "typing" while the person writes. */
function useFaceState(state: BotState, typing: boolean, reachable: boolean): BotFaceState {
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

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** DOM ranges of every match inside what the thread shows of each message, in reading order. */
function rangesFor(root: HTMLElement | null, query: string): Range[] {
  if (!root || !query.trim()) return [];
  const ranges: Range[] = [];
  for (const element of root.querySelectorAll<HTMLElement>("[data-find]")) {
    const nodes: Text[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode())
      if (node instanceof Text) nodes.push(node);
    const text = nodes.map((node) => node.data).join("");
    for (const [start, end] of findIn(text, query)) {
      const range = document.createRange();
      const a = locate(nodes, start);
      const b = locate(nodes, end);
      if (!a || !b) continue;
      range.setStart(a.node, a.offset);
      range.setEnd(b.node, b.offset);
      ranges.push(range);
    }
  }
  return ranges;
}

function locate(nodes: Text[], offset: number): { node: Text; offset: number } | null {
  let left = offset;
  for (const node of nodes) {
    if (left <= node.data.length) return { node, offset: left };
    left -= node.data.length;
  }
  const last = nodes.at(-1);
  return last ? { node: last, offset: last.data.length } : null;
}

/** The match nearest above the middle of what the reader sees. */
function readingIndex(root: HTMLElement | null, ranges: Range[]): number | null {
  if (!root || ranges.length === 0) return null;
  const middle = root.getBoundingClientRect().top + root.clientHeight / 2;
  let found: number | null = null;
  ranges.forEach((range, index) => {
    if (range.getBoundingClientRect().top <= middle) found = index;
  });
  return found;
}

function paint(ranges: Range[], current: number) {
  if (typeof CSS === "undefined" || !("highlights" in CSS)) return;
  CSS.highlights.set("chat-find", new Highlight(...ranges));
  const now = ranges[current];
  if (now) {
    CSS.highlights.set("chat-find-current", new Highlight(now));
    now.startContainer.parentElement?.scrollIntoView({
      block: "center",
      behavior: reducedMotion() ? "auto" : "smooth",
    });
  } else {
    CSS.highlights.delete("chat-find-current");
  }
}

function clearHighlights() {
  if (typeof CSS === "undefined" || !("highlights" in CSS)) return;
  CSS.highlights.delete("chat-find");
  CSS.highlights.delete("chat-find-current");
}
