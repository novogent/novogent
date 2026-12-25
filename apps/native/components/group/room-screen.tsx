import { groupDraftKey, withoutMentions } from "@novogent/core";
import { useRoom } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { useCallback, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { KeyboardAvoidingView, useKeyboardState } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AskCard } from "@/components/chat/ask-card";
import { LatestButton } from "@/components/chat/latest-button";
import { ConnectionLine, ErrorNote } from "@/components/chat/notes";
import { useQuotes } from "@/components/chat/quotes";
import { PausedNotice } from "@/components/company/pause";
import { useBotMachines } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";
import { useOnline } from "@/lib/device";
import { swap } from "@/lib/go";
import { useUploadClient } from "@/lib/upload";
import { useDraft } from "@/lib/use-draft";

import { AudienceLine } from "./audience";
import { RoomComposer, type RoomComposerHandle } from "./room-composer";
import { RoomHeader } from "./room-header";
import { RoomSheet } from "./room-sheet";
import { RoomCantOpen, RoomEmpty, RoomGone, RoomSkeleton } from "./room-states";
import { RoomThread, type RoomThreadHandle } from "./room-thread";

/** One group chat: its members' conversation, each member's work as it happens, and the composer. */
export function RoomScreen({ groupId }: { groupId: string }) {
  const { t } = useTranslation();
  const { groups, wide } = useShell();
  const online = useOnline();
  const insets = useSafeAreaInsets();
  const typing = useKeyboardState((state) => state.isVisible);
  const machines = useBotMachines();
  const { text, setText, quotes, setQuotes } = useDraft(groupDraftKey(groupId));
  const composer = useRef<RoomComposerHandle>(null);
  const thread = useRef<RoomThreadHandle>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [atEnd, setAtEnd] = useState(true);
  const onSent = useCallback(() => {
    setText("");
    setQuotes(() => []);
    thread.current?.toEnd();
  }, [setText, setQuotes]);
  const uploads = useUploadClient();
  const view = useRoom({ groupId, groups, machines, draft: { text, quotes }, onSent, uploads });
  const { room, name, audience, members, labelled, entries, working, submit } = view;
  const focus = useCallback(() => composer.current?.focus(), []);
  const quoting = useQuotes({ quotes, onQuotes: setQuotes, focus, clean: withoutMentions });
  const { retrySend, withdraw } = room;
  const onRetrySend = useCallback((id: string) => void retrySend(id), [retrySend]);
  const onTakeBack = useCallback(
    (id: string) => {
      const taken = withdraw(id);
      composer.current?.setText(taken.text);
      composer.current?.addFiles(taken.files);
    },
    [withdraw],
  );

  // Whoever is taken out of the group loses the room, and a sheet open over it, at once.
  if (room.gone) return <RoomGone groupId={groupId} />;

  const foot = (
    <View className="w-full max-w-2xl gap-3 self-center px-4 pb-6">
      {view.approvals.map(({ ask, botId, hue, botName, answer }) => (
        <AskCard
          key={ask.id}
          ask={ask}
          botId={botId}
          hue={hue}
          botName={botName}
          onRespond={(given) =>
            answer(given.kind === "approval" && given.choice === "once" ? "once" : "deny")
          }
        />
      ))}
      {view.retries.map((retry) => (
        <ErrorNote key={retry.id} text={retry.text} onRetry={retry.again} />
      ))}
      {view.stuck ? <ErrorNote text={t("groups.notes.problem")} /> : null}
      <PausedNotice />
    </View>
  );

  return (
    <View testID="group-room" className="flex-1 bg-bg">
      <RoomHeader
        name={name}
        members={members}
        faces={view.faces}
        speaking={view.speaking}
        line={view.line}
        showBack={!wide}
        onOpenSheet={() => setSheetOpen(true)}
      />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View className="flex-1">
          {room.loaded && entries.length > 0 ? (
            <RoomThread
              ref={thread}
              groupId={groupId}
              entries={entries}
              members={view.speakers}
              mentions={members}
              paused={view.paused}
              onContinue={view.onContinue}
              continuing={view.continuing}
              onQuote={quoting.add}
              onRetrySend={onRetrySend}
              onTakeBack={onTakeBack}
              hasEarlier={room.before !== null}
              loadingEarlier={room.loadingOlder}
              onEarlier={view.onEarlier}
              onAtEnd={setAtEnd}
              foot={foot}
            />
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled">
              {room.loaded ? (
                <RoomEmpty members={labelled} onIntroduce={(words) => void submit(words)} />
              ) : room.historyFailed || !online ? (
                <RoomCantOpen online={online} onRetry={room.retryHistory} />
              ) : (
                <RoomSkeleton />
              )}
              <View className="pt-6">{foot}</View>
            </ScrollView>
          )}
        </View>
        {quoting.surface}
        <View
          style={{ paddingBottom: typing ? 8 : Math.max(insets.bottom, 16) }}
          className="w-full max-w-2xl gap-2 self-center px-4 pt-2"
        >
          {atEnd ? null : <LatestButton onClick={() => thread.current?.toEnd()} />}
          {room.loaded && !(room.connected && online) ? <ConnectionLine online={online} /> : null}
          {audience && audience.people.length > 1 ? (
            <AudienceLine audience={audience} onOpen={() => setSheetOpen(true)} />
          ) : null}
          <RoomComposer
            ref={composer}
            members={members}
            machines={machines}
            draft={text}
            onDraft={setText}
            quotes={quoting.strip}
            working={working}
            {...(view.sendTo ? { sendTo: view.sendTo } : {})}
            onSubmit={submit}
            onStop={view.onStop}
          />
        </View>
      </KeyboardAvoidingView>
      <RoomSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        groupId={groupId}
        name={name}
        members={labelled}
        audience={audience}
        settings={view.settings}
        onRename={room.rename}
        onBots={room.setBots}
        onSetup={room.setup}
        onDelete={() =>
          view.remove(() => {
            setSheetOpen(false);
            swap("/");
          })
        }
      />
    </View>
  );
}
