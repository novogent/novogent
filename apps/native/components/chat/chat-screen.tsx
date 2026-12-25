import { noteQuote } from "@novogent/api/schemas/lookout";
import {
  bySomeoneElse,
  lastSentHere,
  lastUserRow,
  looseAsks,
  looseConnections,
  reactionExpression,
  readerOf,
  viewerOf,
  withQuotes,
  tellsStop,
} from "@novogent/core";
import {
  type ChatNotice,
  type PanelTab,
  useApi,
  useChatCompose,
  useChatRoom,
  useChatStatus,
  useFaceState,
  useRowTarget,
  useSendProblem,
  useTranscript,
  useWarmPickerOptions,
  NAMELESS_BOT,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import type { MenuAction } from "@novogent/ui-native/components/select";
import { useQuery } from "@tanstack/react-query";
import { setStringAsync } from "expo-clipboard";
import { LayoutGrid, ShieldCheck, ShieldOff } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, Share, View } from "react-native";
import { KeyboardAvoidingView, useKeyboardState } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { BotFaceProps } from "@/components/bot-face";
import { useBotRights } from "@/components/bot-page/rights";
import { useChatVoice } from "@/components/call/chat-voice";
import { PausedNotice } from "@/components/company/pause";
import { ConnectCard } from "@/components/connections/connect-card";
import { TopicAudience } from "@/components/group/audience";
import { OwnTopicReaders } from "@/components/group/readers-choice";
import { ModelSheet } from "@/components/model/model-sheet";
import { useBotMachines } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";
import { useBranchTopic, useStartTopic, useTopic } from "@/components/topics/use-topics";
import { useOnline } from "@/lib/device";
import { go } from "@/lib/go";
import { useSession } from "@/lib/session";
import { useAttachments } from "@/lib/upload";
import { useDraft } from "@/lib/use-draft";

import { AskCard } from "./ask-card";
import { BranchContext } from "./branch";
import { ChatBar } from "./chat-bar";
import { ChatDrawer } from "./chat-panel";
import { ChatTray } from "./chat-tray";
import { Composer, type ComposerHandle } from "./composer";
import { shortName } from "./composer-parts";
import { AskFirstItems, useConnectionsNote } from "./composer-tools";
import { ExportSheet } from "./export";
import { FailureCard } from "./failure-card";
import { FindBar } from "./find-bar";
import { ChatHeader } from "./header";
import { HelperCards } from "./helpers";
import { LatestButton } from "./latest-button";
import {
  AsideCard,
  BudgetNote,
  ConnectionLine,
  ErrorNote,
  QuietNote,
  RunningCommands,
} from "./notes";
import { type PanelFile, PanelFileContext, panelFileName, type PanelItem } from "./panel-file";
import { PictureLightbox } from "./panel-reader";
import { ChatRunsContext, type PanelRun, PanelRunContext } from "./panel-run";
import { PinsProvider, useChatPins } from "./pins";
import { PreviewProvider } from "./preview-card";
import { useQuotes } from "./quotes";
import { SnapshotsContext } from "./restore";
import { BotGone, CantOpen, ChatSkeleton, EmptyChat } from "./states";
import { Thread, type ThreadHandle, type TurnContext } from "./thread";
import { useFind, useSeek } from "./use-find";

/** More than a bar of keys for a real keyboard takes, and less than any keyboard on the screen. */
const SCREEN_KEYBOARD = 120;

/**
 * A Bot's chat, its Bot Chat or one of its topics: the conversation, its live work, what it waits
 * on, and the message box, under the header that names the Bot and holds its tools.
 */
export function ChatScreen({
  botId,
  topic = null,
  initialText,
  openAt,
  onOpened,
  seek = null,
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
  /** The passage a search found, which the chat lands on. */
  seek?: string | null;
}) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const { person } = useSession();
  const online = useOnline();
  const insets = useSafeAreaInsets();
  // A real keyboard reports one on the screen too. The bar would go, and come back under the finger
  // that presses Send.
  const typing = useKeyboardState((state) => state.isVisible && state.height > SCREEN_KEYBOARD);
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  useWarmPickerOptions(botId);
  const { roster, appearance, wide } = useShell();
  const machine = useBotMachines().get(botId);
  const bot =
    roster.rows.find((row) => row.id === botId)?.bot ??
    bots.data?.find((each) => each.id === botId);
  const offline = bot?.machine?.state === "offline";
  const name = bot?.name ?? NAMELESS_BOT;
  const hue = hueForBot(bot ?? { id: botId });
  const draftKey = topic ? `${botId}/${topic}` : botId;

  // What the panel shows: its tab, and the file, app or routine run read over it. A picture opens
  // in the lightbox.
  const [panel, setPanel] = useState<PanelTab | null>(null);
  const [panelFile, setPanelFile] = useState<PanelItem | null>(null);
  const [panelRun, setPanelRun] = useState<PanelRun | null>(null);
  const [picture, setPicture] = useState<PanelFile | null>(null);
  const showFile = useCallback((file: PanelItem | null) => {
    if (file === null) return setPanelFile(null);
    if (file.kind !== "app" && viewerOf(panelFileName(file)) === "image") return setPicture(file);
    setPanelRun(null);
    setPanelFile(file);
    setPanel((tab) => tab ?? "work");
  }, []);
  const showRun = useCallback((run: PanelRun | null) => {
    if (run === null) return setPanelRun(null);
    setPanelFile(null);
    setPanelRun(run);
    setPanel((tab) => tab ?? "work");
  }, []);

  const startTopic = useStartTopic(botId);
  const topicTitle = useTopic(botId, topic)?.title ?? null;
  const branch = useBranchTopic(botId, topic);

  // Several people may share the chat: their messages carry their names, and only the reader's own
  // can be edited, taken back or sent again.
  const reader = useMemo(
    () => readerOf({ id: person.id, name: person.name }),
    [person.id, person.name],
  );
  const { may } = useBotRights(botId);
  const manages = may("manage");
  const talks = may("message");
  const onNotice = useCallback(
    (event: ChatNotice) => {
      if (event.type === "notice")
        tell({ text: event.text, ...(event.level === "error" ? { tone: "error" as const } : {}) });
    },
    [tell],
  );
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
  } = useChatRoom({ botId, topic, name, reader, manages, onNotice });

  const kept = useDraft(draftKey, initialText);
  const { text: draft, setText: setDraft, quotes, setQuotes } = kept;
  const attached = useAttachments({ botId, topic });
  const composer = useRef<ComposerHandle>(null);
  const thread = useRef<ThreadHandle>(null);
  const [atEnd, setAtEnd] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [asking, setAsking] = useState(false);
  const [model, setModel] = useState({ open: false, query: "" });
  const openModel = useCallback((query = "") => setModel({ open: true, query }), []);
  const pins = useChatPins(botId, topic);
  const connections = useConnectionsNote(botId);
  // How its face takes a reaction the person gives it.
  const [playing, setPlaying] = useState<BotFaceProps["playing"]>(null);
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

  const editableRow = useMemo(() => lastUserRow(entries), [entries]);
  const { loadOlder, loadTo, loadAll } = chat;
  const onEarlier = useCallback(() => {
    loadOlder().catch(() => tell({ tone: "error", text: t("chat.cantOpen.body") }));
  }, [loadOlder, tell, t]);
  const onWhole = useCallback(() => {
    loadAll().catch(() => tell({ tone: "error", text: t("chat.cantOpen.body") }));
  }, [loadAll, tell, t]);
  const row = useRowTarget(loadTo);
  const { show: showRow } = row;
  useEffect(() => {
    if (openAt === undefined || !chat.loaded) return;
    showRow(openAt);
    onOpened?.();
  }, [openAt, chat.loaded, showRow, onOpened]);
  const find = useFind(entries, () => thread.current?.reading() ?? null);
  const found = useSeek(seek, entries, chat.loaded);

  // A message sent here takes the reader to it.
  const sentHere = lastSentHere(chat.pending);
  useEffect(() => {
    if (sentHere) thread.current?.toEnd();
  }, [sentHere]);
  const stick = useCallback(() => thread.current?.stick(), []);

  // What the thread's rows take is kept stable, so a streaming reply redraws only itself.
  const { react, aside } = chat;
  const focusComposer = useCallback(() => composer.current?.focus(), []);
  const { dictateInto, readAloud } = voice;
  const quoting = useQuotes({
    quotes,
    onQuotes: setQuotes,
    focus: focusComposer,
    mic: dictateInto,
  });
  const quote = quoting.add;
  const ctx = useMemo<TurnContext>(
    () => ({
      botId,
      hue,
      botName: name,
      receipts: chat.receipts,
      kept: chat.kept,
      onRespond: respond,
      ...(askFirstShown === "on" ? { onStopAsking: () => setAskFirst(false) } : {}),
      onReact: (reaction, rowId) => {
        if (reaction) setPlaying({ expression: reactionExpression(reaction) });
        return react(reaction, rowId);
      },
      onQuote: quote,
      asking: {
        send: (asked, question) => {
          thread.current?.toEnd(true);
          aside(withQuotes([asked], question)).catch(() =>
            tell({ tone: "error", text: t("chat.quotes.askFailed") }),
          );
        },
        mic: dictateInto,
      },
      replyActions: readAloud,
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
      aside,
      dictateInto,
      readAloud,
      tell,
      t,
    ],
  );
  const putDraft = useCallback((text: string) => composer.current?.setText(text), []);
  const compose = useChatCompose({
    chatKey: draftKey,
    chat,
    draft: kept,
    commands,
    manages,
    put: putDraft,
    onSent: stick,
    onModel: openModel,
    onModelRefused: () => tell({ text: t("botPage.notGiven.body") }),
  });
  const transcript = useTranscript(name, entries);
  const problem = useSendProblem(chat.error, name);

  if (chat.gone || (bots.isSuccess && !bot)) return <BotGone botId={botId} />;

  const asked = failure?.asked;
  const empty = chat.loaded && entries.length === 0;
  const shownName = machine?.botName ?? name;

  const foot = (
    <View className="w-full max-w-2xl gap-3 self-center px-4 pt-3 pb-8">
      <HelperCards helpers={helpers.turn} onStop={chat.stopHelper} />
      <HelperCards helpers={helpers.background} onStop={chat.stopHelper} />
      {tellsStop(chat, entries) ? <QuietNote>{t("chat.stopped")}</QuietNote> : null}
      {failure ? (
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
      {paused ? (
        <PausedNotice />
      ) : stoppedBy ? (
        <BudgetNote by={stoppedBy} name={name} />
      ) : problem ? (
        <ErrorNote {...problem} />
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
        <ConnectCard key={operation.id} botId={botId} name={name} hue={hue} operation={operation} />
      ))}
      {chat.asides.map((each) => (
        <AsideCard
          key={each.id}
          aside={each}
          botId={botId}
          onDismiss={() => chat.dismissAside(each.id)}
        />
      ))}
    </View>
  );

  const addItems: MenuAction[] = [
    ...(connections
      ? [
          {
            label: connections.label,
            icon: LayoutGrid,
            onPress: () => go(`/bots/${botId}/connections`),
          },
        ]
      : []),
    ...(askFirstShown
      ? [
          {
            label: `${t("chat.composer.askFirst.label")}: ${t(
              askFirstShown === "on" ? "chat.composer.askFirst.ask" : "chat.composer.askFirst.go",
            )}`,
            icon: askFirstShown === "on" ? ShieldCheck : ShieldOff,
            onPress: () => setAsking(true),
          },
        ]
      : []),
  ];
  const lightbox = picture ? (
    <PictureLightbox botId={botId} file={picture} onClose={() => setPicture(null)} />
  ) : null;
  const lookout = {
    note: appearance.appearance.lookout ? chat.lookout : null,
    carrying: compose.carrying,
    botName: name,
    open: chat.openNote,
    explain: chat.explainNote,
    answer: (answer: Parameters<typeof chat.answerNote>[0]) => void chat.answerNote(answer),
    ask: () => {
      const note = chat.lookout;
      if (!note || draft.trim()) return false;
      putDraft(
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
      appearance.update({ lookout: false });
    },
  };

  const screen = (
    <View testID="chat" className="flex-1 bg-bg">
      {find.open ? (
        <FindBar
          query={find.query}
          onQuery={find.search}
          current={find.current}
          total={find.total}
          onStep={find.step}
          onClose={find.end}
        />
      ) : (
        <ChatHeader
          botId={botId}
          hue={hue}
          name={shownName}
          faceState={faceState}
          playing={playing}
          status={machine?.status ?? status}
          showBack={!wide}
          topic={topic}
          goal={chat.goal}
          loop={chat.loop}
          askFirst={askFirstShown}
          thinking={chat.info.thinking}
          onControl={chat.control}
          onAskFirst={setAskFirst}
          onChangeModel={manages ? () => openModel() : undefined}
          onFind={() => {
            find.begin();
            void loadAll().catch(() => undefined);
          }}
          onPins={() => setPanel("pins")}
          pinCount={pins.pins.length}
          onCopy={() => {
            void setStringAsync(transcript().text).then(
              (done) => done && tell({ text: t("chat.menu.copied") }),
            );
          }}
          onExport={() => setExporting(true)}
          onShare={() => {
            const { title, text } = transcript();
            void Share.share({ title, message: text }).catch(() => undefined);
          }}
          onInfo={() => setPanel("info")}
          actions={voice.callButton}
        />
      )}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View className="flex-1">
          {chat.loaded && !empty ? (
            <PinsProvider value={pins.value}>
              <PreviewProvider value={previewChat}>
                <Thread
                  ref={thread}
                  entries={entries}
                  ctx={ctx}
                  editableRow={busy ? null : editableRow}
                  reader={reader}
                  editingRow={compose.editingRow}
                  onEdit={compose.edit}
                  onRetry={compose.retry}
                  onTakeBack={compose.takeBack}
                  onQueued={compose.changeQueued}
                  hasEarlier={chat.cursor !== null}
                  loadingEarlier={chat.loadingOlder}
                  onEarlier={onEarlier}
                  spoken={voice.spoken}
                  hit={find.hit ?? found}
                  target={row.target}
                  onReached={row.reached}
                  onAtEnd={setAtEnd}
                  foot={foot}
                />
              </PreviewProvider>
            </PinsProvider>
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
              <View className="w-full max-w-2xl self-center px-4">
                {empty ? (
                  <EmptyChat
                    botId={botId}
                    hue={hue}
                    name={name}
                    role={bot?.description}
                    settingUp={bot?.settingUp === true}
                    onStarter={putDraft}
                  />
                ) : chat.historyFailed || offline || !online ? (
                  <CantOpen
                    online={online}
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
                )}
              </View>
              {foot}
            </ScrollView>
          )}
        </View>
        <View
          style={{ paddingBottom: typing ? 8 : Math.max(insets.bottom, 8) }}
          className="w-full max-w-2xl gap-2 self-center px-4 pt-2"
        >
          {atEnd || !chat.loaded || empty ? null : (
            <LatestButton onClick={() => thread.current?.toEnd(true)} />
          )}
          {chat.loaded && !(chat.connected && online) ? <ConnectionLine online={online} /> : null}
          <RunningCommands processes={processes} onStop={stopProcess} />
          <ChatTray botId={botId} main={bot?.isDefault === true} lookout={lookout} />
          {topic && audience ? (
            <TopicAudience
              botId={botId}
              topic={topic}
              audience={audience}
              onChanged={refreshAudience}
            />
          ) : topic && empty ? (
            <OwnTopicReaders botId={botId} topic={topic} keep={draft.trim() !== ""} />
          ) : null}
          <Composer
            ref={composer}
            botName={name}
            {...(topicTitle
              ? { placeholder: t("topics.placeholder", { name: shortName(topicTitle) }) }
              : {})}
            draft={draft}
            onDraft={setDraft}
            quotes={quoting.strip}
            busy={busy}
            editing={compose.editing}
            onStopEditing={compose.stopEditing}
            commands={commands}
            attached={attached}
            {...(chat.info.busyInput ? { busyInput: chat.info.busyInput } : {})}
            onSubmit={compose.submit}
            onStop={() => void chat.stop()}
            addItems={addItems}
            addDot={
              connections?.waiting === true || (askFirstShown !== null && askFirstShown !== "on")
            }
            accessory={voice.dictation}
          />
          {typing ? null : (
            <ChatBar botId={botId} botName={shownName} hue={hue} topic={topic} onPanel={setPanel} />
          )}
        </View>
      </KeyboardAvoidingView>

      {quoting.surface}
      {voice.surface}
      <ChatDrawer
        tab={panel}
        onTab={setPanel}
        onClose={() => setPanel(null)}
        botId={botId}
        topic={topic}
        name={name}
        busy={busy}
        info={chat.info}
        askFirst={askFirst}
        onChangeModel={manages ? () => openModel() : undefined}
        onNewTopic={talks ? startTopic : undefined}
        pins={pins.pins}
        pinsFailed={pins.failed}
        onShowPin={showRow}
        onUnpin={(pin) => void pins.unpin(pin)}
        entries={entries}
        older={chat.cursor === null ? null : { busy: chat.loadingOlder, load: onWhole }}
        file={panelFile}
        onFile={showFile}
        run={panelRun}
        onRun={showRun}
        preview={previewChat}
        version={turnsDone}
        over={panel ? lightbox : null}
      />
      {panel ? null : lightbox}
      <AskFirstItems
        state={askFirstShown}
        name={name}
        open={asking}
        onClose={() => setAsking(false)}
        onChange={setAskFirst}
      />
      <ExportSheet
        open={exporting}
        onOpenChange={setExporting}
        botId={botId}
        topic={topic}
        name={name}
      />
      <ModelSheet
        key={model.query}
        open={model.open}
        onOpenChange={(open) => setModel((now) => ({ ...now, open }))}
        bot={{ id: botId, name, hue }}
        query={model.query}
      />
    </View>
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
