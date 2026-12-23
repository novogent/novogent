import type { Ask } from "@novogent/api/schemas/chat";
import {
  memberFace,
  membersLive,
  mentionWord,
  nextSpeakers,
  pausedRound,
  roomLine,
  roomTimeline,
  useGroupRoom,
  groupDraftKey,
  quoteInDraft,
  withoutMentions,
  type GroupUpload,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import type { BotFaceState } from "@novogent/tokens";
import { cn } from "@novogent/ui/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { AskCard } from "@/components/chat/ask-card";
import { LatestButton } from "@/components/chat/latest-button";
import { ConnectionLine, ErrorNote } from "@/components/chat/notes";
import { SelectionQuote } from "@/components/chat/selection-quote";
import { useFollowEnd } from "@/components/chat/use-follow-end";
import "@/components/chat/chat.css";
import { PausedNotice } from "@/components/company/pause";
import { carriesFiles } from "@/components/files/drag";
import { RosterMachines, useBotMachines } from "@/components/roster/machines";
import { useOnline, useWide } from "@/components/shell/browser";
import { useShell } from "@/components/shell/shell-context";
import { drafts } from "@/lib/drafts";
import { client } from "@/utils/orpc";

import { AudienceLine } from "./audience";
import { useFormerMembers, useGroupMembers, useJoinNames } from "./members";
import { RoomComposer, type RoomComposerHandle } from "./room-composer";
import { RoomHeader } from "./room-header";
import { RoomSheet } from "./room-sheet";
import { RoomCantOpen, RoomEmpty, RoomGone, RoomSkeleton } from "./room-states";
import { RoomThread } from "./room-thread";
import { useRoomLineWords } from "./words";

/** One group chat: its members' conversation, each member's work as it happens, and the composer. */
export function RoomScreen({ groupId }: { groupId: string }) {
  const { t } = useTranslation();
  const wide = useWide();
  const online = useOnline();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { groups } = useShell();
  const listed = groups.groups.find((group) => group.id === groupId);
  const room = useGroupRoom({ client, groupId });
  const members = useGroupMembers(room.group?.members ?? listed?.members);
  const machines = useBotMachines();
  // Keep the original names for mention matching and the room's stored handles.
  const labelled = useMemo(
    () =>
      members.map((member) => {
        const machine = machines.get(member.id);
        return { ...member, name: machine?.botName ?? member.name, machine };
      }),
    [members, machines],
  );
  const former = useFormerMembers(room.items, members);
  const speakers = useMemo(() => [...labelled, ...former], [labelled, former]);
  const name = room.group?.name ?? listed?.name ?? "";
  const audience = room.group?.audience ?? null;
  const baseHue = members[0]?.hue ?? 265;

  const entries = useMemo(() => roomTimeline(room, members), [room, members]);
  const live = useMemo(() => membersLive(room), [room]);
  const paused = useMemo(
    () => pausedRound(room.items, room.status?.maxContinues ?? 0),
    [room.items, room.status?.maxContinues],
  );

  const [draft, setDraftState] = useState(() => drafts.read(groupDraftKey(groupId)));
  const setDraft = useCallback(
    (value: string) => {
      setDraftState(value);
      drafts.write(groupDraftKey(groupId), value);
    },
    [groupId],
  );
  useEffect(() => setDraftState(drafts.read(groupDraftKey(groupId))), [groupId]);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const quote = useCallback(
    (text: string) =>
      composer.current?.setText(quoteInDraft(withoutMentions(text), draftRef.current)),
    [],
  );
  const asked = useMemo(
    () => nextSpeakers(draft, members, room.status?.settings ?? null),
    [draft, members, room.status?.settings],
  );
  const addressing = asked.everyone ? [] : asked.ids;
  const joinNames = useJoinNames();
  const nameOf = (id: string) => {
    const member = members.find((each) => each.id === id);
    return (
      machines.get(id)?.botName ??
      (member ? mentionWord(member, members) : t("groups.notes.someone"))
    );
  };
  const sendTo =
    asked.everyone || !asked.ids.length
      ? undefined
      : t("groups.sendTo", { names: joinNames(asked.ids.map(nameOf)) });

  const lineWords = useRoomLineWords(labelled);
  const line = lineWords(
    roomLine({
      status: room.status,
      live,
      stopping: room.stopping,
      addressing,
      memberCount: members.length,
    }),
  );
  const running = room.status?.activity.find((row) => row.state === "running")?.botId ?? null;
  const faces = useMemo(() => {
    const out: Record<string, BotFaceState> = {};
    for (const member of members) {
      const face = memberFace(room, member.id);
      // Whoever the person is addressing looks down to listen.
      out[member.id] = face === "idle" && addressing.includes(member.id) ? "listening" : face;
    }
    if (!room.connected && room.loaded) for (const id of Object.keys(out)) out[id] = "offline";
    return out;
  }, [members, room, addressing]);

  const composer = useRef<RoomComposerHandle>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [continuing, setContinuing] = useState(false);
  const follow = useFollowEnd(scroller);
  const { send, stop, continueRound, approve, retryTurn, rename, setup, remove } = room;
  const submit = useCallback(
    (text: string, files: GroupUpload[] = []) => {
      if (!send(text, members, files)) {
        if (text.trim()) toast.error(t("groups.whichBot"));
        return false;
      }
      setDraft("");
      follow.stick();
      return true;
    },
    [send, members, follow, setDraft, t],
  );
  const onStop = useCallback(() => {
    stop().catch(() => toast.error(t("groups.stopFailed")));
  }, [stop, t]);
  const onContinue = useCallback(
    (discussion: string) => {
      setContinuing(true);
      continueRound(discussion)
        .catch(() => toast.error(t("groups.notes.continueFailed")))
        .finally(() => setContinuing(false));
    },
    [continueRound, t],
  );
  const onRetrySend = useCallback((id: string) => void room.retrySend(id), [room]);
  const onTakeBack = useCallback(
    (id: string) => {
      const { text, files } = room.withdraw(id);
      composer.current?.setText(text);
      composer.current?.addFiles(files.map(({ file }) => file));
    },
    [room],
  );
  const onEarlier = useCallback(() => {
    void room.loadOlder().catch(() => toast.error(t("groups.cantOpen.body")));
  }, [room, t]);

  // Esc closes the top layer first; with nothing open it stops the round. Typing goes to the composer.
  const working = room.status?.working ?? false;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const layer = document.querySelector("dialog[open], [role='menu'], [role='listbox']");
      if (event.key === "Escape") {
        if (!layer && working) onStop();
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
  }, [working, onStop]);

  if (room.gone) return <RoomGone groupId={groupId} />;

  const empty = room.loaded && entries.length === 0;
  const approvals = room.status?.approvals ?? [];
  const retries = room.status?.retries ?? [];

  return (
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
        name={name}
        members={members}
        faces={faces}
        speaking={running}
        line={line}
        showBack={!wide}
        scrolled={follow.scrolled}
        onOpenSheet={() => setSheetOpen(true)}
      />

      <div
        ref={scroller}
        role="log"
        aria-label={t("groups.messages")}
        tabIndex={0}
        onScroll={follow.onScroll}
        className="relative flex-1 overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus-ring"
      >
        <div className="mx-auto max-w-184 px-4 pt-6 pb-10 sm:px-6">
          {!room.loaded ? (
            room.historyFailed ? (
              <RoomCantOpen onRetry={room.retryHistory} />
            ) : (
              <RoomSkeleton />
            )
          ) : empty ? (
            <RoomEmpty members={labelled} onIntroduce={(text) => void submit(text)} />
          ) : (
            <RosterMachines value={machines}>
              <RoomThread
                groupId={groupId}
                entries={entries}
                members={speakers}
                mentions={members}
                paused={paused}
                onContinue={onContinue}
                continuing={continuing}
                onQuote={quote}
                onRetrySend={onRetrySend}
                onTakeBack={onTakeBack}
                hasEarlier={room.before !== null}
                loadingEarlier={room.loadingOlder}
                onEarlier={onEarlier}
              />
            </RosterMachines>
          )}
          <div className="mt-6 flex flex-col gap-3 empty:hidden">
            {approvals.map((approval) => {
              const member = labelled.find((each) => each.id === approval.botId);
              const ask: Ask = {
                kind: "approval",
                id: approval.id,
                choices: ["once", "deny"],
                target: "command",
                ...(approval.command ? { command: approval.command } : {}),
                ...(approval.description ? { description: approval.description } : {}),
              };
              return (
                <div key={approval.id}>
                  <AskCard
                    ask={ask}
                    botId={approval.botId}
                    hue={member?.hue ?? baseHue}
                    botName={member?.name ?? t("groups.notes.someone")}
                    onRespond={async (answer) => {
                      const choice =
                        answer.kind === "approval" && answer.choice === "once" ? "once" : "deny";
                      await approve(approval.id, choice).catch((error: unknown) => {
                        toast.error(t("groups.notes.approveFailed"));
                        throw error;
                      });
                    }}
                  />
                </div>
              );
            })}
            {retries.map((retry) => (
              <ErrorNote
                key={retry.id}
                text={
                  retry.botId
                    ? t("groups.notes.failed", { name: nameOf(retry.botId) })
                    : t("groups.notes.blocked")
                }
                onRetry={() => {
                  retryTurn(retry.id).catch(() => toast.error(t("groups.notes.retryFailed")));
                }}
              />
            ))}
            {room.status?.problem ? <ErrorNote text={t("groups.notes.problem")} /> : null}
            <PausedNotice />
          </div>
        </div>
      </div>

      <SelectionQuote thread={scroller} onQuote={quote} />

      <div
        className={cn(
          "relative shrink-0",
          wide ? "px-8 pt-2 pb-6" : "px-4 pb-[max(env(safe-area-inset-bottom),1.5rem)]",
        )}
      >
        <div id="group-dock" className="relative mx-auto flex max-w-184 flex-col gap-2">
          {!follow.atEnd ? <LatestButton onClick={() => follow.toEnd(true)} /> : null}
          {(!room.connected && room.loaded) || !online ? <ConnectionLine online={online} /> : null}
          {audience && audience.people.length > 1 ? (
            <AudienceLine audience={audience} onOpen={() => setSheetOpen(true)} />
          ) : null}
          <RoomComposer
            ref={composer}
            layout={wide ? "stacked" : "pill"}
            members={members}
            machines={machines}
            draft={draft}
            onDraft={setDraft}
            working={working}
            {...(sendTo ? { sendTo } : {})}
            onSubmit={submit}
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
        settings={room.status?.settings ?? null}
        onRename={rename}
        onBots={room.setBots}
        onSetup={setup}
        onDelete={async () => {
          await remove();
          setSheetOpen(false);
          toast(t("groups.sheet.deleted", { name }));
          void queryClient.invalidateQueries();
          void navigate({ to: "/", replace: true });
        }}
      />
    </div>
  );
}
