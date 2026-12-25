import { readFileRef } from "@novogent/api/schemas/file-ref";
import { groupView } from "@novogent/api/schemas/group-id";
import { GROUP_MAX_FILES } from "@novogent/api/schemas/group-limits";
import {
  checkGroupFiles,
  groupDraftKey,
  outgoingText,
  roomReplies,
  takeableInRoom,
  toNames,
  withoutMentions,
  type FileMark,
  type GroupUpload,
} from "@novogent/core";
import { ReplyNotesContext, useReplyNotes, useRoom, type PanelFile } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { AskCard } from "@/components/chat/ask-card";
import { LaterStrip } from "@/components/chat/later-strip";
import { LatestButton } from "@/components/chat/latest-button";
import { ConnectionLine, ErrorNote } from "@/components/chat/notes";
import { useQuotes } from "@/components/chat/quotes";
import { useReaderMark } from "@/components/chat/speaker";
import { TakingContext, useTaking } from "@/components/chat/taking";
import { useFollowEnd } from "@/components/chat/use-follow-end";
import "@/components/chat/chat.css";
import { PausedNotice } from "@/components/company/pause";
import { carriesFiles } from "@/components/files/drag";
import { MarkingContext, SentMarkContext } from "@/components/marks/marking";
import { useMarkedSend, type MarksSending } from "@/components/marks/send";
import { useShowSentMark } from "@/components/marks/sent";
import { RosterMachines, useBotMachines } from "@/components/roster/machines";
import { useOnline, useWide } from "@/components/shell/browser";
import { useShell } from "@/components/shell/shell-context";
import { useDraft } from "@/lib/use-draft";

import { AudienceLine } from "./audience";
import { RoomComposer, type RoomComposerHandle } from "./room-composer";
import { NotesPage, RoomViews, type RoomView } from "./notes-page";
import { RoomHeader } from "./room-header";
import { RoomSheet } from "./room-sheet";
import { RoomCantOpen, RoomEmpty, RoomGone, RoomSkeleton } from "./room-states";
import { RoomThread } from "./room-thread";
import { TurnStrip } from "./turn-strip";
import { usePointedMessage } from "./use-pointed-message";

const PictureLightbox = lazy(() =>
  import("@/components/chat/panel-reader").then((module) => ({ default: module.PictureLightbox })),
);

/** One group chat: its members' conversation, each member's work as it happens, and the composer. */
export function RoomScreen({
  groupId,
  view: side,
  at,
}: {
  groupId: string;
  view: RoomView;
  /** The message to open the group at. */
  at?: string;
}) {
  const { t } = useTranslation();
  const wide = useWide();
  const online = useOnline();
  const navigate = useNavigate();
  const { groups } = useShell();
  const machines = useBotMachines();
  const { text: draft, setText: setDraft, quotes, setQuotes } = useDraft(groupDraftKey(groupId));
  const composer = useRef<RoomComposerHandle>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  // Opened once the notes stay, so a change being written survives a look at the messages.
  const [notesOpened, setNotesOpened] = useState(side === "notes");
  if (side === "notes" && !notesOpened) setNotesOpened(true);
  const [dragging, setDragging] = useState(false);
  const follow = useFollowEnd(scroller);
  const { stick } = follow;
  const onSide = (next: RoomView) => {
    // The messages lose their place while they are hidden, so they come back at the newest.
    stick();
    void navigate({
      to: "/groups/$groupId",
      params: { groupId },
      search: next === "notes" ? { view: next } : {},
      replace: true,
    });
  };
  const onSent = useCallback(() => {
    setDraft("");
    setQuotes(() => []);
    stick();
  }, [setDraft, setQuotes, stick]);
  const written = useRef(draft);
  useEffect(() => {
    written.current = draft;
  }, [draft]);
  const onBack = useCallback(
    (words: string, files: GroupUpload[]) => {
      // Into the draft, which the group keeps when the person has left it, over what came since.
      const since = written.current.trim();
      setDraft(since ? `${words}\n\n${since}` : words);
      setQuotes((held) => [...quotes, ...held]);
      composer.current?.addFiles(files.map(({ file }) => file));
    },
    [quotes, setDraft, setQuotes],
  );
  const self = useReaderMark();
  const view = useRoom({
    groupId,
    me: self.id,
    groups,
    machines,
    draft: { text: draft, quotes },
    onSent,
    onBack,
  });
  const { room, name, audience, members, labelled, entries, working, submit, onStop } = view;
  const focusComposer = useCallback(() => composer.current?.focus(), []);
  // A group shows its Bots' pictures and has no panel for other files, so only pictures are marked.
  const [picture, setPicture] = useState<PanelFile | null>(null);
  const showMarked = useCallback(({ file, name, version }: FileMark) => {
    if (file.kind === "chat")
      setPicture({ kind: "chat", door: file.door, path: file.path, name, size: version.size });
  }, []);
  const { speakers } = view;
  const readTakeable = useCallback(
    () =>
      takeableInRoom(entries, {
        groupId,
        reader: { id: self.id, name: self.name },
        nameOf: (botId) =>
          speakers.find(({ id }) => id === botId)?.name ?? t("groups.notes.someone"),
      }),
    [entries, groupId, self.id, self.name, speakers, t],
  );
  const {
    taking,
    stop: stopTaking,
    passage,
    bar: takeBar,
  } = useTaking({ chat: groupView(groupId), botId: null, read: readTakeable });
  const quoting = useQuotes({
    thread: scroller,
    quotes,
    onQuotes: setQuotes,
    wide,
    focus: focusComposer,
    clean: withoutMentions,
    onTask: passage ?? undefined,
    onFile: showMarked,
  });
  const quote = quoting.add;
  const turns = useMemo(
    () => entries.flatMap((entry) => (entry.kind === "section" ? entry.turns : [])),
    [entries],
  );
  const replies = useMemo(() => roomReplies(entries), [entries]);
  const byReply = useReplyNotes({ groupId }, replies);
  const replyNotes = useMemo(() => ({ byReply, again: null }), [byReply]);
  const showSentMark = useShowSentMark(turns, quoting.showSent);
  const noFiles = members.some((member) => member.elsewhere);
  const stageCopy = useCallback(
    async (file: File, beside: readonly GroupUpload[]): Promise<GroupUpload | null> => {
      const held = beside.map((each) => each.file);
      if (noFiles || !checkGroupFiles([file], held).accepted.length) return null;
      return { file, preview: URL.createObjectURL(file) };
    },
    [noFiles],
  );
  const sendMarked = useMarkedSend({
    chat: groupId,
    quotes,
    limit: GROUP_MAX_FILES,
    stage: stageCopy,
    send: (
      text: string,
      files: GroupUpload[],
      sending: MarksSending,
      _copied: boolean,
      at?: number,
    ) => submit(text, files, sending, at),
  });
  const { others } = view;
  const laterWords = useMemo(
    () => ({
      shown: (text: string) => toNames(text, members, others),
      sent: (text: string) => (text ? outgoingText(text, members, others) : ""),
    }),
    [members, others],
  );
  usePointedMessage({
    scroller,
    at: side === "messages" ? at : undefined,
    loaded: room.loaded,
    entries: view.rows,
    more: room.before !== null,
    loading: room.loadingOlder,
    onEarlier: view.onEarlier,
  });
  const [tellingId, setTellingId] = useState<string | null>(null);
  const tellingNow = useRef(false);
  // Once its turn is over the message goes to the group again; the draft stays.
  const telling = view.turns.some((turn) => turn.botId === tellingId && turn.state === "working")
    ? labelled.find((member) => member.id === tellingId)
    : undefined;
  const submitDraft = async (text: string, files: GroupUpload[], sendAt?: number) => {
    if (!telling || sendAt !== undefined) return sendMarked.submit(text, files, sendAt);
    if (files.length > 0) {
      toast.error(t("groups.turns.tellNoFiles"));
      return false;
    }
    // The words stay in the box until the turn took them, so a second Enter must not say them twice.
    if (tellingNow.current) return false;
    tellingNow.current = true;
    const went = await view.tellTurn(telling.id, text).finally(() => {
      tellingNow.current = false;
    });
    if (went) setTellingId(null);
    return went;
  };
  const onRetrySend = useCallback((id: string) => void room.retrySend(id), [room]);
  const onTakeBack = useCallback(
    (id: string) => {
      const { text, files } = room.withdraw(id);
      composer.current?.setText(text);
      composer.current?.addFiles(files.map(({ file }) => file));
    },
    [room],
  );
  // Esc closes the top layer first; with nothing open it stops the round. Typing goes to the composer.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // The notes hide the round and the message box these keys are for.
      if (event.defaultPrevented || side === "notes") return;
      const layer = document.querySelector("dialog[open], [role='menu'], [role='listbox']");
      if (event.key === "Escape") {
        if (!layer && taking.on) {
          event.preventDefault();
          stopTaking();
        } else if (!layer && working) {
          event.preventDefault();
          onStop();
        }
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
      )
        composer.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [side, working, onStop, taking.on, stopTaking]);

  if (room.gone) return <RoomGone groupId={groupId} />;

  const empty = room.loaded && entries.length === 0;

  const screen = (
    <div
      className="relative flex h-pane flex-col bg-bg"
      onDragEnter={(event) => {
        if (carriesFiles(event)) setDragging(true);
      }}
      onDragOver={(event) => {
        if (carriesFiles(event)) event.preventDefault();
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        setDragging(false);
        composer.current?.addFiles([...event.dataTransfer.files]);
      }}
    >
      {dragging ? (
        <div className="pointer-events-none absolute inset-2 z-20 grid place-items-center rounded-3xl bg-accent-soft ring-2 ring-focus-ring ring-inset">
          <p className="rounded-full bg-elevated px-5 py-2.5 text-subhead font-medium shadow-float">
            {members.some((member) => member.elsewhere)
              ? t("groups.files.elsewhere")
              : t("groups.files.dropTo")}
          </p>
        </div>
      ) : null}
      <h1 className="sr-only">{t("groups.heading", { name })}</h1>
      <RoomHeader
        groupId={groupId}
        name={name}
        members={members}
        faces={view.faces}
        speaking={view.speaking}
        line={view.line}
        showBack={!wide}
        scrolled={side === "messages" && follow.scrolled}
        views={wide ? <RoomViews value={side} onChange={onSide} /> : null}
        onOpenSheet={() => setSheetOpen(true)}
      />
      {wide ? null : <RoomViews value={side} onChange={onSide} className="mx-4 mb-1 shrink-0" />}
      {notesOpened ? (
        <section
          aria-label={t("groups.view.notes")}
          className={cn("flex-1 overflow-y-auto overscroll-contain", side !== "notes" && "hidden")}
        >
          <div className="mx-auto max-w-(--ng-chat-w) px-4 pt-6 pb-10 sm:px-6">
            <NotesPage
              groupId={groupId}
              live={room.status?.settings.notes}
              speakers={view.speakers}
            />
          </div>
        </section>
      ) : null}

      <div
        ref={scroller}
        role="log"
        aria-label={t("groups.messages")}
        tabIndex={0}
        onScroll={follow.onScroll}
        className={cn(
          "relative flex-1 overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus-ring",
          side === "notes" && "hidden",
        )}
      >
        <div className="mx-auto max-w-(--ng-chat-w) px-4 pt-6 pb-10 sm:px-6">
          {!room.loaded ? (
            room.historyFailed || !online ? (
              <RoomCantOpen online={online} onRetry={room.retryHistory} />
            ) : (
              <RoomSkeleton />
            )
          ) : empty ? (
            <RoomEmpty members={labelled} onIntroduce={(text) => void submit(text)} />
          ) : (
            <RosterMachines value={machines}>
              <RoomThread
                groupId={groupId}
                rows={view.rows}
                {...(at ? { pointed: at } : {})}
                members={view.speakers}
                mentions={members}
                paused={view.paused}
                onContinue={view.onContinue}
                continuing={view.continuing}
                onQuote={quote}
                onRetrySend={onRetrySend}
                onTakeBack={onTakeBack}
                hasEarlier={room.before !== null}
                loadingEarlier={room.loadingOlder}
                onEarlier={view.onEarlier}
              />
            </RosterMachines>
          )}
          <div className="mt-6 flex flex-col gap-3 empty:hidden">
            {view.approvals.map(({ ask, botId, hue, botName, answer }) => (
              <div key={ask.id}>
                <AskCard
                  ask={ask}
                  botId={botId}
                  hue={hue}
                  botName={botName}
                  onRespond={(given) =>
                    answer(given.kind === "approval" && given.choice === "once" ? "once" : "deny")
                  }
                />
              </div>
            ))}
            {view.retries.map(({ id, text, again }) => (
              <ErrorNote key={id} text={text} onRetry={again} />
            ))}
            {view.stuck ? <ErrorNote text={t("groups.notes.problem")} /> : null}
            <PausedNotice />
          </div>
        </div>
      </div>

      {quoting.surface}

      <div
        className={cn(
          "relative shrink-0",
          side === "notes" && "hidden",
          wide ? "px-8 pt-2 pb-6" : "px-4 pb-[max(env(safe-area-inset-bottom),1.5rem)]",
        )}
      >
        <div id="group-dock" className="relative mx-auto flex max-w-(--ng-chat-w) flex-col gap-2">
          {!follow.atEnd ? <LatestButton onClick={() => follow.toEnd(true)} /> : null}
          {(!room.connected && room.loaded) || !online ? <ConnectionLine online={online} /> : null}
          {audience && audience.people.length > 1 ? (
            <AudienceLine audience={audience} onOpen={() => setSheetOpen(true)} />
          ) : null}
          {takeBar}
          <TurnStrip
            turns={view.turns}
            members={labelled}
            onHold={view.onHold}
            onRelease={view.onRelease}
            onTell={(botId) => {
              setTellingId(botId);
              requestAnimationFrame(focusComposer);
            }}
          />
          <LaterStrip
            chat={`group/${groupId}`}
            words={laterWords}
            {...(audience ? { audience: audience.revision } : {})}
          />
          <RoomComposer
            ref={composer}
            layout={wide ? "stacked" : "pill"}
            members={members}
            people={view.others}
            {...(view.onlyTold ? { onlyTold: view.onlyTold } : {})}
            telling={telling ? { name: telling.name, onCancel: () => setTellingId(null) } : null}
            machines={machines}
            draft={draft}
            onDraft={setDraft}
            quotes={quoting.strip}
            working={working}
            {...(view.sendTo ? { sendTo: view.sendTo } : {})}
            preparing={sendMarked.preparing}
            onSubmit={submitDraft}
            onStop={onStop}
          />
        </div>
      </div>

      <RoomSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        groupId={groupId}
        name={name}
        members={labelled}
        audience={audience}
        settings={view.settings}
        holds={view.holds}
        onQuiet={(botId, quiet) =>
          quiet ? view.onHold(botId, "quiet") : view.onRelease(botId, "quiet")
        }
        onNotes={() => {
          setSheetOpen(false);
          onSide("notes");
        }}
        onRename={room.rename}
        onBots={room.setBots}
        onSetup={room.setup}
        onDelete={() =>
          view.remove(() => {
            setSheetOpen(false);
            void navigate({ to: "/", replace: true });
          })
        }
      />
      {picture ? (
        <Suspense fallback={null}>
          <PictureLightbox
            botId={readFileRef(picture.path)?.botId ?? ""}
            file={picture}
            onClose={() => setPicture(null)}
          />
        </Suspense>
      ) : null}
    </div>
  );
  return (
    <MarkingContext.Provider value={quoting.marking}>
      <SentMarkContext.Provider value={showSentMark}>
        <ReplyNotesContext.Provider value={replyNotes}>
          <TakingContext.Provider value={taking}>{screen}</TakingContext.Provider>
        </ReplyNotesContext.Provider>
      </SentMarkContext.Provider>
    </MarkingContext.Provider>
  );
}
