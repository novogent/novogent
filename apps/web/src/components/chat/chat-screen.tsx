import { noteQuote } from "@novogent/api/schemas/lookout";
import type { ChatPin } from "@novogent/api/schemas/pins";
import {
  answerableAgain,
  bySomeoneElse,
  chatReplies,
  entryOfRow,
  questionBefore,
  withQuotes,
  findIn,
  lastSentHere,
  lastUserRow,
  looseAsks,
  looseConnections,
  MAX_ATTACHMENTS,
  reactionExpression,
  readerOf,
  startHit,
  stepHit,
  newestAddress,
  viewerOf,
  tellsStop,
  takeable,
  withStarter,
  type DraftQuote,
  type FileMark,
  type StagedFile,
} from "@novogent/core";
import {
  askAnswerKey,
  type ChatNotice,
  ReplyNotesContext,
  type SendAt,
  type SendWay,
  SnapshotsContext,
  useChatCompose,
  useChatRoom,
  useChatStatus,
  useFaceState,
  useLater,
  useReplyNotes,
  useSendProblem,
  useSettledAnswers,
  useStarters,
  useTranscript,
  NAMELESS_BOT,
  useRoutineOffers,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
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
import { KeptAnswers } from "@/components/for-you/kept-answers";
import { RoutineOffers } from "@/components/for-you/routine-offers";
import { MarkingContext, SentMarkContext } from "@/components/marks/marking";
import { useMarkedSend, type MarksSending } from "@/components/marks/send";
import { useShowSentMark } from "@/components/marks/sent";
import { useWarmPickerOptions } from "@/components/model/use-picker-options";
import { useOnline, useWide } from "@/components/shell/browser";
import { useBotMachines } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";
import { TopicAudience } from "@/components/group/audience";
import { OwnTopicReaders } from "@/components/group/readers-choice";
import { ChatCall } from "@/components/meetings/call-card";
import {
  useBranchTopic,
  useMoveToTopic,
  useStartTopic,
  useTopic,
} from "@/components/topics/use-topics";
import { authClient } from "@/lib/auth-client";
import { useSentFrom } from "@/lib/sent-from";
import { moveDraft, movedFiles, useDraft } from "@/lib/use-draft";
import { orpc } from "@/utils/orpc";

import "./chat.css";
import { AboveBox, useCostLine, useMemoryBoxLine } from "./above-box";
import { AskCard } from "./ask-card";
import { HeldNote } from "./ask-owner";
import { BranchContext } from "./branch";
import { CarryCard } from "./carry-card";
import { WaitCards } from "./wait-cards";
import { ChatBar } from "./chat-bar";
import { Composer, type ComposerHandle } from "./composer";
import { shortName } from "./composer-parts";
import {
  AskFirstChip,
  AskFirstItems,
  ConnectionsItem,
  TeachItem,
  useConnectionsNote,
} from "./composer-tools";
import { ModelChip, ThinkingSub } from "./thinking-sub";
import { ContextMeter } from "./context-meter";
import { FindBar } from "./find-bar";
import { LaterStrip } from "./later-strip";
import { GoalCard, GoalSheet } from "./goal-terms";
import { ChatHeader } from "./header";
import { HelperCards } from "./helpers";
import { LatestButton } from "./latest-button";
import { MessagePlaceContext } from "./message-menu";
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
import { BotGone, CantOpen, ChatSkeleton, EmptyChat, Starters } from "./states";
import { Thread } from "./thread";
import { useCopy } from "./use-copy";
import { useFollowEnd } from "./use-follow-end";
import { useQuotes } from "./quotes";
import { useShowRow } from "./use-show-row";
import { usePaneId } from "./pane";
import { PanelFileContext, panelFileName, type PanelFile, type PanelItem } from "./panel-file";
import { ChatRunsContext, PanelRunContext, type PanelRun } from "./panel-run";
import { useChatPanel, type PanelTab } from "./panel-state";
import { ChatTray } from "./chat-tray";
import { TakingContext, useTaking } from "./taking";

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
const TeachSheet = lazy(() =>
  import("@/components/lessons/teach-sheet").then((module) => ({ default: module.TeachSheet })),
);
const ExportSheet = lazy(() =>
  import("./export").then((module) => ({ default: module.ExportSheet })),
);

/**
 * Entries a long chat draws at first, and how many more each "Earlier" adds before reading older
 * pages: about ten phone screens, so opening a chat draws what can be read rather than its history.
 */
const WINDOW = 40;
const NO_QUOTES: DraftQuote[] = [];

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
  const { t } = useTranslation();
  // One from work on the board is for everyone who gives this Bot work, and waits in For you.
  const offers = useRoutineOffers(botId).filter(({ own }) => own);
  const dockId = usePaneId("chat-dock");
  const wide = useWide();
  const online = useOnline();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  useWarmPickerOptions(botId);
  const { roster, lookout: lookoutChoice, suggestNext } = useShell();
  const machine = useBotMachines().get(botId);
  const bot =
    roster.rows.find((row) => row.id === botId)?.bot ??
    bots.data?.find((each) => each.id === botId);
  const offline = bot?.machine?.state === "offline";
  const name = bot?.name ?? NAMELESS_BOT;
  const hue = hueForBot(bot ?? { id: botId });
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

  // Several people may share the chat: their messages carry their names, and only the reader's own
  // can be edited, taken back or sent again.
  const user = authClient.useSession().data?.user;
  const reader = useMemo(
    () => (user ? readerOf({ id: user.id, name: user.name }) : null),
    [user?.id, user?.name],
  );
  const { may } = useBotRights(botId);
  const manages = may("manage");
  const sentFrom = useSentFrom();
  const {
    chat,
    audience,
    refreshAudience,
    paused,
    stoppedBy,
    chatRuns,
    entries,
    failure,
    busy,
    snapshots,
    previewChat,
    turnsDone,
    askFirst,
    askFirstShown,
    setAskFirst,
    processes,
    stopProcess,
    commands,
    respond,
    helpers,
  } = useChatRoom({ botId, topic, name, reader, manages, sentFrom, onNotice: showNotice });
  // Offline nothing brings a chat never opened before, so it is told rather than shown as loading.
  const unopened = !chat.loaded && !online;
  // The thread draws from deferred copies, in slices between other work: a long chat opening, or a
  // change every turn reads, never holds the page still while it redraws.
  const drawn = useDeferredValue(entries);

  // A file its Bot worked on again opens by the newest address the conversation gives it.
  const reading = useMemo(() => {
    const file = openFile?.file ?? null;
    return file?.kind === "chat" ? { ...file, path: newestAddress(drawn, file.path) } : file;
  }, [openFile, drawn]);

  const kept = useDraft(draftKey, initialText);
  const { text: draft, setText: setDraft, quotes, setQuotes } = kept;

  const [finding, setFinding] = useState(false);
  const { copy } = useCopy();
  const [modelOpen, setModelOpen] = useState(false);
  const [modelQuery, setModelQuery] = useState("");
  // What waits for the model the sheet was opened for.
  const modelChosen = useRef<(() => void) | null>(null);
  const openModel = useCallback((query = "", chosen: (() => void) | null = null) => {
    modelChosen.current = chosen;
    setModelQuery(query);
    setModelOpen(true);
  }, []);
  // A sheet's code loads the first time it opens and stays, so closing it can animate.
  const [modelUsed, setModelUsed] = useState(false);
  useEffect(() => {
    if (modelOpen) setModelUsed(true);
  }, [modelOpen]);
  const [goalOpen, setGoalOpen] = useState(false);
  // Null until the export sheet first opens.
  const [exporting, setExporting] = useState<boolean | null>(null);
  const [teaching, setTeaching] = useState<boolean | null>(null);
  const [dragging, setDragging] = useState(false);
  const composer = useRef<ComposerHandle>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const pins = useChatPins(botId, topic);
  const connections = useConnectionsNote(botId);
  const talks = may("message");
  // How its face takes a reaction the person gives it.
  const [playing, setPlaying] = useState<FacePlay | null>(null);
  const faceState = useFaceState(
    chat.state,
    draft.length > 0,
    !offline && (chat.connected || !chat.loaded),
  );
  const { status, activity } = useChatStatus(chat.turn?.steps, faceState, bot?.description ?? "");
  const voice = useChatVoice({
    botId,
    topic,
    name,
    hue,
    chat,
    entries,
    draft,
    composer,
    activity,
    wide,
  });

  // What stands unsent goes along to a topic started from here, its files too.
  const continueInTopic = useMoveToTopic(
    botId,
    useCallback(
      (opened: string) =>
        moveDraft(draftKey, `${botId}/${opened}`, composer.current?.takeFiles() ?? []),
      [botId, draftKey],
    ),
  );
  useEffect(() => {
    const files = movedFiles(draftKey);
    if (files.length) composer.current?.addFiles(files);
  }, [draftKey]);
  const costLine = useCostLine({
    chat: draftKey,
    botId,
    topic,
    info: chat.info,
    busy,
    onNewTopic: continueInTopic,
  });

  const memoryLine = useMemoryBoxLine(botId, name, chat.memory);
  const memorySaid = memoryLine !== null && chat.memory.since !== null;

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
    (rowId: number, heading?: string) => {
      setDrawerAt(null);
      showInChat(rowId, heading);
    },
    [showInChat],
  );
  const readDrawn = useRef(drawn);
  readDrawn.current = drawn;
  const messagePlace = useMemo(
    () => ({
      chat: draftKey,
      show: showRow,
      questionOf: (rowId: number) => {
        const entry = readDrawn.current[entryOfRow(readDrawn.current, rowId)];
        const view = scroller.current;
        const reply =
          entry && view?.querySelector<HTMLElement>(`[data-entry="${CSS.escape(entry.id)}"]`);
        // A reply that fits the screen has its question in view already.
        if (!reply || !view || reply.offsetHeight <= view.clientHeight) return null;
        return questionBefore(readDrawn.current, entry.id);
      },
    }),
    [draftKey, showRow],
  );
  useEffect(() => {
    if (openAt === undefined || !chat.loaded) return;
    showInChat(openAt);
    onOpened?.();
  }, [openAt, chat.loaded, showInChat, onOpened]);

  // Stick to the end while the reader is there; otherwise offer "Latest".
  const { atEnd, scrolled, onScroll, toEnd, stick } = useFollowEnd(scroller);
  const sentHere = lastSentHere(chat.pending);
  useEffect(() => {
    if (sentHere) {
      stick();
      toEnd();
    }
  }, [sentHere, stick, toEnd]);

  // Find in chat.
  const [findQuery, setFindQuery] = useState("");
  const [findIndex, setFindIndex] = useState(-1);
  const [findTotal, setFindTotal] = useState(0);
  const findRanges = useRef<Range[]>([]);
  /** The match shown and the words it was found by, kept as older messages arrive around it. */
  const shownHit = useRef<{ query: string; range: Range } | null>(null);
  const openFind = useCallback(() => {
    setFinding(true);
    setEverything(true);
    void chat.loadAll().catch(() => undefined);
  }, [chat]);
  const closeFind = useCallback(() => {
    setFinding(false);
    setFindQuery("");
    shownHit.current = null;
    clearHighlights();
    composer.current?.focus();
  }, []);
  useEffect(() => {
    if (!finding) return;
    const ranges = rangesFor(scroller.current, findQuery);
    findRanges.current = ranges;
    setFindTotal(ranges.length);
    const reading = readingIndex(scroller.current, ranges);
    const held = shownHit.current?.query === findQuery ? shownHit.current.range : null;
    const kept = held ? ranges.findIndex((range) => sameStart(range, held)) : -1;
    const first = startHit(
      ranges.map((_range, index) => ({ entryId: String(index), index: 0 })),
      ranges.map((_range, index) => String(index)),
      reading === null ? null : String(reading),
    );
    const start = kept >= 0 ? kept : first;
    const hit = ranges[start];
    shownHit.current = hit ? { query: findQuery, range: hit } : null;
    setFindIndex(start);
    paint(ranges, start);
    // Re-run when the drawn entries change (older pages arriving while find is open).
  }, [finding, findQuery, drawn.length]);
  // Older messages arrive and pictures measure around the match, so it is held in the middle until
  // the reader moves the chat.
  useEffect(() => {
    const el = scroller.current;
    const content = el?.firstElementChild;
    const range = findRanges.current[findIndex];
    if (!finding || !el || !content || !range) return;
    const hold = new ResizeObserver(() => bringInto(range));
    const letGo = () => hold.disconnect();
    const moves = ["wheel", "touchmove", "pointerdown"] as const;
    hold.observe(content);
    for (const move of moves) el.addEventListener(move, letGo, { passive: true });
    return () => {
      letGo();
      for (const move of moves) el.removeEventListener(move, letGo);
    };
  }, [finding, findIndex, findQuery, drawn.length]);
  const stepFind = (direction: "previous" | "next") => {
    const next = stepHit(findRanges.current.length, findIndex, direction);
    const hit = findRanges.current[next];
    if (hit) shownHit.current = { query: findQuery, range: hit };
    setFindIndex(next);
    paint(findRanges.current, next);
  };

  const settled = useSettledAnswers((answer) =>
    answer.key.startsWith("ask:") && answer.botId === botId && answer.topic === topic
      ? chat.loaded && chat.connected
        ? chat.asks.some((ask) => askAnswerKey(botId, ask.id) === answer.key)
        : null
      : null,
  );

  // Callbacks the thread's memoized rows take are kept stable, so a streaming reply redraws only itself.
  const { react } = chat;
  const focusComposer = useCallback(() => composer.current?.focus(), []);
  const showMarked = useCallback(
    ({ file, name, version }: FileMark) => {
      switch (file.kind) {
        case "folder":
          return showFile({ kind: "folder", path: file.path });
        case "chat":
          return showFile({
            kind: "chat",
            door: file.door,
            path: file.path,
            name,
            size: version.size,
          });
        case "app":
          return showFile({ kind: "app", name: file.app, page: file.page });
        case "preview": {
          const drawn = [
            ...(scroller.current?.querySelectorAll(
              `[data-preview-page="${CSS.escape(file.path)}"]`,
            ) ?? []),
          ].at(-1);
          if (drawn) drawn.scrollIntoView({ block: "center" });
          else toast.error(t("files.marks.pageNotFound"));
        }
      }
    },
    [showFile, t],
  );
  const readTakeable = useCallback(
    () => takeable(drawn, { botId, botName: name, reader }),
    [drawn, botId, name, reader],
  );
  const {
    taking,
    stop: stopTaking,
    passage,
    bar: takeBar,
  } = useTaking({ chat: draftKey, botId, read: readTakeable });
  const quoting = useQuotes({
    thread: scroller,
    quotes,
    onQuotes: setQuotes,
    wide,
    focus: focusComposer,
    onFile: showMarked,
    onTask: passage ?? undefined,
    onAsk: (asked, question) => {
      toEnd(true);
      chat
        .aside(withQuotes([asked], question))
        .catch(() => toast.error(t("chat.quotes.askFailed")));
    },
    mic: voice.dictateInto,
  });
  const quote = quoting.add;
  const showSentMark = useShowSentMark(entries, quoting.showSent);
  const ctx = useMemo(
    () => ({
      botId,
      topic,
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
      ...(manages ? { onModel: () => openModel() } : {}),
      replyActions: voice.readAloud,
      memorySaid,
    }),
    [
      botId,
      topic,
      hue,
      name,
      chat.receipts,
      chat.kept,
      respond,
      askFirstShown,
      setAskFirst,
      react,
      quote,
      manages,
      openModel,
      voice.readAloud,
      memorySaid,
    ],
  );
  const drawnCtx = useDeferredValue(ctx);
  const replies = useMemo(() => chatReplies(entries, botId), [entries, botId]);
  const byReply = useReplyNotes({ botId, topic }, replies);
  const { resend } = chat;
  const shared = audience !== null;
  const replyNotes = useMemo(() => {
    const asked =
      talks && !busy
        ? answerableAgain(entries, (entry) => !bySomeoneElse(entry.author, reader))
        : null;
    if (!asked) return { byReply, again: null };
    const { reply, rowId, text, leaves } = asked;
    const run = () =>
      void resend(rowId, text).catch(() => toast.error(t("chat.memory.againFailed")));
    const menu = shared ? null : { withModel: manages ? () => openModel("", run) : null, leaves };
    return { byReply, again: { reply, run, menu } };
  }, [entries, byReply, talks, busy, reader, resend, t, shared, manages, openModel]);
  const putDraft = useCallback((text: string) => composer.current?.setText(text), []);
  const { set: setLater } = useLater(audience?.revision);
  const shownChat = useRef(draftKey);
  useEffect(() => {
    shownChat.current = draftKey;
  }, [draftKey]);
  const keepLater = async (text: string, files: StagedFile[], sendAt?: number) => {
    const picked = files.flatMap(({ file }) => (file instanceof File ? [file] : []));
    const kept = await setLater(draftKey, {
      text,
      files: picked,
      ...(sendAt === undefined ? {} : { sendAt }),
    });
    // Files that did not go come back only to the box they were in.
    if (!kept && shownChat.current === draftKey) composer.current?.addFiles(picked);
    return kept;
  };
  const compose = useChatCompose({
    chatKey: draftKey,
    chat,
    draft: kept,
    commands,
    manages,
    put: putDraft,
    onSent: () => {
      stick();
      voice.sent();
    },
    onModel: openModel,
    onLater: keepLater,
    ...(paused || stoppedBy ? { onHold: keepLater } : {}),
    onModelRefused: () =>
      void toast(t("botPage.notGiven.title", { name }), {
        description: t("botPage.notGiven.body"),
      }),
  });
  const { editing, leaveEdit } = compose;
  const { upload } = chat;
  const stageCopy = useCallback(
    async (file: File): Promise<StagedFile> => {
      const staged = await upload(file);
      return {
        upload: staged,
        file,
        local: { kind: staged.kind, name: file.name, preview: URL.createObjectURL(file) },
      };
    },
    [upload],
  );
  const sendMarked = useMarkedSend({
    chat: draftKey,
    quotes: editing ? NO_QUOTES : quotes,
    limit: MAX_ATTACHMENTS,
    stage: stageCopy,
    send: (
      text: string,
      files: StagedFile[],
      sending: MarksSending,
      copied: boolean,
      how: SendWay | SendAt | undefined,
    ) => {
      // An edit begun meanwhile keeps the message for when it ends.
      if (sending && compose.editing) return;
      // A message with files waits for the reply rather than changing its course.
      compose.submit(text, files, copied && how === "redirect" ? "queue" : how, sending);
    },
  });
  const transcript = useTranscript(name, entries);
  const problem = useSendProblem(chat.error, name);
  // Once its turn runs, the thread says that the reply goes on.
  const carrying = chat.turn ? null : chat.carry;

  // Keyboard: Esc closes the top layer before it stops a reply; ⌘/Ctrl+F finds; typing goes to the composer.
  const keysHere = !pane || pane.active;
  useEffect(() => {
    if (!keysHere) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const layer = document.querySelector("dialog[open], [role='menu'], [role='listbox']");
      if (event.key === "Escape") {
        if (layer || finding) return;
        if (taking.on) {
          event.preventDefault();
          stopTaking();
        } else if (editing) {
          event.preventDefault();
          leaveEdit();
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
  }, [keysHere, finding, editing, leaveEdit, busy, chat, openFind, taking.on, stopTaking]);

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    composer.current?.addFiles([...event.dataTransfer.files]);
  };

  const empty = chat.loaded && entries.length === 0;
  const settingUp = bot?.settingUp === true;
  // Nobody wrote here yet: an earlier page still to load may hold a message.
  const unasked =
    chat.loaded && chat.cursor === null && !entries.some(({ kind }) => kind === "user");
  const { starters, firstWork } = useStarters(botId, { settingUp, enabled: unasked });
  const startWith = (message: string) =>
    composer.current?.setText(withStarter(draft, message, starters));

  if (chat.gone || (bots.isSuccess && !bot)) return <BotGone botId={botId} />;

  const asked = failure?.asked;
  // Bones stay until the first draw of a loaded history lands, so the screen never goes blank.
  const drawing = chat.loaded && drawn.length === 0 && entries.length > 0;

  const panelProps = {
    botId,
    topic,
    name,
    busy,
    info: chat.info,
    askFirst,
    onNewTopic: startTopic,
    pins: pins.pins,
    pinsFailed: pins.failed,
    onShow: showRow,
    shared,
    onUnpin: (pin: ChatPin) => void pins.unpin(pin),
    entries: drawn,
    older:
      chat.cursor === null
        ? null
        : {
            busy: chat.loadingOlder,
            load: () => void chat.loadAll().catch(() => toast.error(t("chat.cantOpen.body"))),
          },
    file: reading,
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
            onGoalTerms={() => setGoalOpen(true)}
            onAskFirst={setAskFirst}
            onChangeModel={manages ? () => openModel() : undefined}
            onFind={openFind}
            onPins={() => openPanel("pins")}
            pinCount={pins.pins.length}
            onCopy={() => {
              void copy(transcript().text).then((ok) => ok && toast(t("chat.menu.copied")));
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
          <div className="mx-auto max-w-(--ng-chat-w) px-4 pt-6 pb-10 sm:px-6">
            {!chat.loaded || drawing ? (
              chat.historyFailed || offline || unopened ? (
                <CantOpen
                  botId={botId}
                  hue={hue}
                  detail={machine?.status}
                  online={online}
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
                settingUp={settingUp}
                starters={starters}
                onStarter={startWith}
              />
            ) : (
              <PinsProvider value={pins.value}>
                <MessagePlaceContext.Provider value={messagePlace}>
                  <PreviewProvider value={previewChat}>
                    <ReplyNotesContext.Provider value={replyNotes}>
                      <Thread
                        entries={drawn}
                        ctx={drawnCtx}
                        editableRow={busy ? null : editableRow}
                        reader={reader}
                        editingRow={compose.editingRow}
                        onEdit={compose.edit}
                        onRetry={compose.retry}
                        onTakeBack={compose.takeBack}
                        onQueued={compose.changeQueued}
                        from={from}
                        hasEarlier={from > 0 || chat.cursor !== null}
                        loadingEarlier={chat.loadingOlder}
                        onEarlier={onEarlier}
                        spoken={voice.spoken}
                      />
                    </ReplyNotesContext.Provider>
                  </PreviewProvider>
                </MessagePlaceContext.Provider>
              </PinsProvider>
            )}
            <div className="mt-6 flex flex-col gap-3 empty:hidden">
              {firstWork && unasked && !empty && !drawing && !busy ? (
                <Starters starters={starters} onStarter={startWith} />
              ) : null}
              {[helpers.turn, helpers.background].map((each, index) => (
                <HelperCards
                  key={index}
                  botId={botId}
                  topic={topic}
                  botName={name}
                  helpers={each}
                  onStop={chat.stopHelper}
                />
              ))}
              {!carrying && tellsStop(chat, entries) ? (
                <QuietNote>{t("chat.stopped")}</QuietNote>
              ) : null}
              {carrying ? (
                <CarryCard
                  botId={botId}
                  topic={topic}
                  name={name}
                  carry={carrying}
                  reader={reader}
                  manages={manages}
                  onModel={(chosen) => openModel("", chosen)}
                />
              ) : failure ? (
                <FailureCard
                  botId={botId}
                  topic={topic}
                  name={name}
                  error={failure.error}
                  failure={failure.failure}
                  onModel={() => openModel()}
                  {...(asked?.text && !bySomeoneElse(asked.author, reader)
                    ? { onRetry: () => void chat.send(asked.text) }
                    : {})}
                />
              ) : null}
              {chat.goal?.status === "active" && chat.goal.turnsUsed === 0 && talks ? (
                <GoalCard goal={chat.goal} onEdit={() => setGoalOpen(true)} />
              ) : null}
              <WaitCards botId={botId} topic={topic} name={name} />
              <RoutineOffers offers={offers} />
              {paused ? (
                <PausedNotice>
                  <HeldNote botId={botId} everyBot />
                </PausedNotice>
              ) : stoppedBy ? (
                <BudgetNote by={stoppedBy} name={name}>
                  <HeldNote botId={botId} />
                </BudgetNote>
              ) : problem ? (
                <ErrorNote {...problem} />
              ) : null}
              <KeptAnswers answers={settled} />
              {looseAsks(chat).map((ask) => (
                <AskCard
                  key={ask.id}
                  ask={ask}
                  botId={botId}
                  hue={hue}
                  botName={name}
                  topic={topic}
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
              {voice.forgotten ? <QuietNote>{t("call.status.unheard")}</QuietNote> : null}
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
          <div id={dockId} className="relative mx-auto flex max-w-(--ng-chat-w) flex-col gap-2">
            {!atEnd ? <LatestButton onClick={() => toEnd(true)} /> : null}
            <AboveBox
              connection={
                (!chat.connected && chat.loaded) || !online ? (
                  <ConnectionLine online={online} />
                ) : null
              }
              running={
                processes.length ? (
                  <RunningCommands processes={processes} onStop={stopProcess} />
                ) : null
              }
              lines={talks ? [memoryLine, costLine] : []}
              tray={
                <ChatTray
                  key={botId}
                  botId={botId}
                  main={bot?.isDefault === true}
                  lookout={{
                    note: lookoutChoice.on ? chat.lookout : null,
                    carrying: compose.carrying,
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
                      compose.carry(note.id);
                      return true;
                    },
                    turnOff: () => {
                      void chat.answerNote("dismissed");
                      lookoutChoice.set(false);
                    },
                  }}
                />
              }
              readers={
                topic && audience ? (
                  <TopicAudience
                    botId={botId}
                    topic={topic}
                    audience={audience}
                    onChanged={refreshAudience}
                  />
                ) : topic && empty ? (
                  <OwnTopicReaders botId={botId} topic={topic} keep={draft.trim() !== ""} />
                ) : null
              }
              later={
                <>
                  {topic ? null : <ChatCall botId={botId} name={name} />}
                  {takeBar}
                  <LaterStrip
                    key={`later-${draftKey}`}
                    chat={draftKey}
                    {...(audience?.revision === undefined ? {} : { audience: audience.revision })}
                  />
                </>
              }
            />
            <Composer
              ref={composer}
              layout={wide ? "stacked" : "pill"}
              botName={name}
              {...(topicTitle
                ? { placeholder: t("topics.placeholder", { name: shortName(topicTitle) }) }
                : {})}
              suggestion={chat.asks.length > 0 || !suggestNext.on ? null : chat.suggestion}
              draft={draft}
              onDraft={setDraft}
              quotes={quoting.strip}
              topic={topic}
              onThing={quoting.name}
              busy={busy}
              working={busy}
              botId={botId}
              editing={editing}
              onStopEditing={compose.stopEditing}
              commands={commands}
              {...(chat.info.busyInput ? { busyInput: chat.info.busyInput } : {})}
              upload={chat.upload}
              preparing={sendMarked.preparing}
              onSubmit={(text, files, how) => void sendMarked.submit(text, files, how)}
              onSendLater={(text, files, at) => void sendMarked.submit(text, files, { at })}
              onStop={() => void chat.stop()}
              addItems={
                <>
                  {manages ? (
                    <ThinkingSub
                      botId={botId}
                      name={name}
                      thinking={chat.info.thinking}
                      onChangeModel={() => openModel()}
                    />
                  ) : null}
                  <TeachItem onOpen={() => setTeaching(true)} />
                  {connections ? <ConnectionsItem botId={botId} label={connections.label} /> : null}
                  <AskFirstItems state={askFirstShown} name={name} onChange={setAskFirst} />
                </>
              }
              addDot={connections?.waiting ?? false}
              chips={
                <>
                  {manages ? (
                    <ModelChip
                      botId={botId}
                      name={name}
                      thinking={chat.info.thinking}
                      model={chat.info.model ?? null}
                      onChangeModel={() => openModel()}
                    />
                  ) : null}
                  <AskFirstChip state={askFirstShown} name={name} onChange={setAskFirst} />
                </>
              }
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
      {teaching !== null ? (
        <Suspense fallback={null}>
          <TeachSheet
            // What was typed for one chat is never sent into another.
            key={draftKey}
            open={teaching}
            onOpenChange={setTeaching}
            botId={botId}
            // Where others read along a Bot opens nothing of one person's, so the lesson gets a
            // topic of its own.
            {...(audience
              ? {}
              : {
                  chat: {
                    botId,
                    topic,
                    upload: chat.upload,
                    // It waits for the reply being written rather than changing its course.
                    send: (text, files) => chat.send(text, files, { how: "queue" }),
                  },
                })}
          />
        </Suspense>
      ) : null}
      {goalOpen && chat.goal ? (
        <GoalSheet goal={chat.goal} chat={chat} onClose={() => setGoalOpen(false)} />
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
            onChosen={() => modelChosen.current?.()}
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
            <BranchContext.Provider value={talks ? branch : null}>
              <MarkingContext.Provider value={talks ? quoting.marking : null}>
                <SentMarkContext.Provider value={showSentMark}>
                  <TakingContext.Provider value={taking}>{screen}</TakingContext.Provider>
                </SentMarkContext.Provider>
              </MarkingContext.Provider>
            </BranchContext.Provider>
          </SnapshotsContext.Provider>
        </ChatRunsContext.Provider>
      </PanelRunContext.Provider>
    </PanelFileContext.Provider>
  );
}

/** Hermes's own lines over the chat, each as one toast that its key replaces or takes away. */
function showNotice(event: ChatNotice): void {
  const id = `hermes-notice:${event.key}`;
  if (event.type === "notice.clear") {
    toast.dismiss(id);
    return;
  }
  const show =
    event.level === "error" ? toast.error : event.level === "warning" ? toast.warning : toast;
  show(event.text, { id, ...(event.ttlMs ? { duration: event.ttlMs } : {}) });
}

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

/** At once: a glide misses its match when older messages arrive or measure on the way. */
const bringInto = (range: Range) =>
  range.startContainer.parentElement?.scrollIntoView({ block: "center", behavior: "instant" });

const sameStart = (a: Range, b: Range) =>
  a.startContainer === b.startContainer && a.startOffset === b.startOffset;

function paint(ranges: Range[], current: number) {
  if (typeof CSS === "undefined" || !("highlights" in CSS)) return;
  CSS.highlights.set("chat-find", new Highlight(...ranges));
  const now = ranges[current];
  if (now) {
    CSS.highlights.set("chat-find-current", new Highlight(now));
    bringInto(now);
  } else {
    CSS.highlights.delete("chat-find-current");
  }
}

function clearHighlights() {
  if (typeof CSS === "undefined" || !("highlights" in CSS)) return;
  CSS.highlights.delete("chat-find");
  CSS.highlights.delete("chat-find-current");
}
