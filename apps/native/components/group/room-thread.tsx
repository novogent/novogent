import { personId } from "@novogent/api/schemas/person";
import { type PausedRound, type RoomEntry, timeHeader } from "@novogent/core";
import { type MemberView, useRoomNoteWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { CalendarClock, CircleAlert, Play, RotateCw } from "lucide-react-native";
import {
  memo,
  type ReactElement,
  type Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  View,
} from "react-native";

import { PersonBubble } from "@/components/chat/bubbles";
import { Markdown } from "@/components/chat/markdown";
import { Mentions } from "@/components/chat/mention";
import { ErrorNote, QuietNote } from "@/components/chat/notes";
import {
  BotSpeaker,
  PersonSpeaker,
  usePeoplePictures,
  useReaderMark,
} from "@/components/chat/speaker";
import { finishedReply, type TurnContext, TurnView } from "@/components/chat/turn";
import { useShell } from "@/components/shell/shell-context";

import { MessageFiles, PendingFiles } from "./message-files";

type Section = Extract<RoomEntry, { kind: "section" }>;
type NoteEntry = Extract<RoomEntry, { kind: "note" }>;
type PersonEntry = Extract<RoomEntry, { kind: "person" }>;

const noReceipts = {};
const nothing = async () => undefined;
/** How close to the end a reader is still at it, and follows what grows there. */
const NEAR_END = 80;

/** One speaker's run of replies: the face and the name, then each reply. */
const SpeakerSection = memo(function SpeakerSection({
  section,
  member,
  latestReply,
  onQuote,
}: {
  section: Section;
  member: MemberView | undefined;
  latestReply: string | undefined;
  onQuote: (text: string) => void;
}) {
  const { t } = useTranslation();
  const hue = member?.hue ?? 0;
  const name = member?.name ?? t("groups.notes.someone");
  const ctx = useMemo<TurnContext>(
    () => ({
      botId: section.botId,
      hue,
      botName: name,
      receipts: noReceipts,
      onRespond: nothing,
      onReact: nothing,
      onQuote,
    }),
    [section.botId, hue, name, onQuote],
  );
  return (
    <View testID={`speaker-${section.botId}`} className="gap-3">
      <BotSpeaker
        botId={section.botId}
        hue={hue}
        name={name}
        live={section.live}
        at={section.turns[0]?.startedAt ?? null}
      />
      {section.turns.map((turn) => (
        <TurnView key={turn.id} turn={turn} ctx={ctx} latest={turn.id === latestReply} />
      ))}
    </View>
  );
});

/** What happened in the group between the messages. */
function NoteLine({
  entry,
  members,
  paused,
  onContinue,
  continuing,
}: {
  entry: NoteEntry;
  members: readonly MemberView[];
  paused: PausedRound | null;
  onContinue: (discussion: string) => void;
  continuing: boolean;
}) {
  const { t } = useTranslation();
  const words = useRoomNoteWords(members);
  const { note } = entry;
  const text = words(note, entry.count ?? 0);
  if (text === null) return null;
  if (note.note === "failed")
    return (
      <ErrorNote
        text={text}
        {...(note.detail
          ? { detail: t("groups.notes.failedDetail", { message: note.detail }) }
          : {})}
      />
    );
  if (note.note !== "paused") return <QuietNote>{text}</QuietNote>;
  return (
    <View className="items-center gap-2">
      <Text size="footnote" tone="ink-2" className="text-center">
        {text}
      </Text>
      {paused?.id === note.id ? (
        <>
          <Text size="caption" tone="ink-2" className="max-w-96 text-center">
            {t("groups.notes.pausedHint")}
          </Text>
          {paused.canContinue ? (
            <Button
              testID="group-continue"
              busy={continuing}
              icon={Play}
              onPress={() => onContinue(paused.discussion)}
            >
              {t("groups.notes.continue")}
            </Button>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

/** A person's message with who wrote it, its files, and what to do when it was not sent. */
function PersonEntryView({
  groupId,
  entry,
  writer,
  onRetrySend,
  onTakeBack,
}: {
  groupId: string;
  entry: PersonEntry;
  /** Null when the message before is by the same person. */
  writer: { name: string; picture: string | null } | null;
  onRetrySend: (pendingId: string) => void;
  onTakeBack: (pendingId: string) => void;
}) {
  const { t } = useTranslation();
  const { pendingId } = entry;
  return (
    <View className="items-end gap-1.5">
      {writer ? <PersonSpeaker name={writer.name} picture={writer.picture} /> : null}
      {entry.files ? (
        <MessageFiles
          groupId={groupId}
          messageId={entry.files.messageId}
          files={entry.files.list}
        />
      ) : entry.pendingFiles ? (
        <PendingFiles files={entry.pendingFiles} />
      ) : null}
      {entry.text ? (
        <PersonBubble
          waiting={entry.pending === "sending"}
          failed={entry.pending === "failed"}
          text={entry.text}
        />
      ) : null}
      {entry.pending === "sending" ? (
        <View className="flex-row items-center gap-1.5">
          <ActivityIndicator size="small" />
          <Text size="caption" tone="ink-2">
            {t("chat.sending")}
          </Text>
        </View>
      ) : entry.pending === "failed" && pendingId ? (
        <View className="flex-row flex-wrap items-center justify-end gap-1">
          <Icon icon={CircleAlert} size={14} tone="danger" />
          <Text size="caption" tone="danger" accessibilityLiveRegion="polite">
            {t("chat.notSent")}
          </Text>
          <Button size="sm" icon={RotateCw} onPress={() => onRetrySend(pendingId)}>
            {t("chat.sendAgain")}
          </Button>
          <Button variant="quiet" size="sm" onPress={() => onTakeBack(pendingId)}>
            {t("chat.editUnsent")}
          </Button>
        </View>
      ) : null}
      {entry.audienceChanged ? (
        <Text size="caption" tone="ink-2" accessibilityRole="alert" className="text-end">
          {t("groups.people.changed")}
        </Text>
      ) : null}
    </View>
  );
}

export interface RoomThreadHandle {
  /** Goes to the newest message and follows it from there. */
  toEnd: () => void;
}

/** The group's conversation, oldest first, which stays at its end while the reader is there. */
export function RoomThread({
  ref,
  groupId,
  entries,
  members,
  mentions,
  paused,
  onContinue,
  continuing,
  onQuote,
  onRetrySend,
  onTakeBack,
  hasEarlier,
  loadingEarlier,
  onEarlier,
  onAtEnd,
  foot,
}: {
  ref: Ref<RoomThreadHandle>;
  groupId: string;
  entries: RoomEntry[];
  /** Everyone who speaks in it, Bots no longer in the group included. */
  members: readonly MemberView[];
  mentions: readonly MemberView[];
  paused: PausedRound | null;
  onContinue: (discussion: string) => void;
  continuing: boolean;
  /** Puts words of a reply at the top of the message box as a quote. */
  onQuote: (text: string) => void;
  onRetrySend: (pendingId: string) => void;
  onTakeBack: (pendingId: string) => void;
  hasEarlier: boolean;
  loadingEarlier: boolean;
  onEarlier: () => void;
  onAtEnd: (atEnd: boolean) => void;
  /** What waits under the newest message, such as a step a member asks about. */
  foot: ReactElement;
}) {
  const { t, i18n } = useTranslation();
  const self = useReaderMark();
  const { now } = useShell().roster;
  const pictures = usePeoplePictures(
    entries.some((entry) => entry.kind === "person" && entry.from),
  );
  const list = useRef<FlashListRef<RoomEntry>>(null);
  const following = useRef(true);
  const latest = entries
    .flatMap((entry) => (entry.kind === "section" ? entry.turns : []))
    .findLast(finishedReply);
  const latestReply = latest?.id;

  const toEnd = useCallback((animated: boolean) => {
    following.current = true;
    list.current?.scrollToEnd({ animated });
  }, []);
  useImperativeHandle(ref, () => ({ toEnd: () => toEnd(true) }), [toEnd]);

  // A screen reader hears each reply that arrives while the room is open, not those it opened with.
  const heard = useRef(latestReply);
  useEffect(() => {
    if (!latest || heard.current === latest.id) return;
    heard.current = latest.id;
    const by = entries.find(
      (entry) => entry.kind === "section" && entry.turns.some(({ id }) => id === latest.id),
    );
    const name =
      by?.kind === "section" ? members.find((member) => member.id === by.botId)?.name : undefined;
    const said = latest.groups.flatMap((group) => (group.kind === "text" ? [group.text] : []));
    AccessibilityInfo.announceForAccessibility([name, ...said].filter(Boolean).join(": "));
  }, [latest, entries, members]);

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const end = contentSize.height - contentOffset.y - layoutMeasurement.height < NEAR_END;
    following.current = end;
    onAtEnd(end);
  };

  const writerOf = (entry: RoomEntry | undefined) =>
    entry?.kind === "person" ? (entry.from?.id ?? self.id) : null;
  const draw = (entry: RoomEntry, index: number) => {
    switch (entry.kind) {
      case "time": {
        const { day, time } = timeHeader(entry.at, now, i18n.language, {
          today: t("chat.today"),
          yesterday: t("chat.yesterday"),
        });
        return (
          <Text size="caption" tone="ink-2" className="text-center">
            <Text size="caption" tone="ink-2" strong>
              {day}
            </Text>{" "}
            {time}
          </Text>
        );
      }
      case "person": {
        const from = entry.from?.id === self.id ? null : entry.from;
        return (
          <PersonEntryView
            groupId={groupId}
            entry={entry}
            writer={
              writerOf(entries[index - 1]) === writerOf(entry)
                ? null
                : from
                  ? { name: from.name, picture: pictures.get(personId(from.id)) ?? null }
                  : self
            }
            onRetrySend={onRetrySend}
            onTakeBack={onTakeBack}
          />
        );
      }
      case "routine":
        return (
          <View className="gap-2 rounded-xl bg-fill-1 px-4 py-3">
            <View className="flex-row items-center gap-2">
              <Icon icon={CalendarClock} size={16} tone="ink-2" />
              <Text size="footnote" tone="ink-2" strong className="flex-1">
                {entry.name
                  ? t("groups.notes.routine", { name: entry.name })
                  : t("groups.notes.routineUnnamed")}
              </Text>
            </View>
            <Markdown text={entry.text} at={entry.at} />
          </View>
        );
      case "section":
        return (
          <SpeakerSection
            section={entry}
            member={members.find((member) => member.id === entry.botId)}
            latestReply={latestReply}
            onQuote={onQuote}
          />
        );
      case "note":
        return (
          <NoteLine
            entry={entry}
            members={members}
            paused={paused}
            onContinue={onContinue}
            continuing={continuing}
          />
        );
    }
  };

  return (
    <Mentions.Provider value={mentions}>
      <FlashList
        ref={list}
        testID="group-thread"
        accessibilityLabel={t("groups.messages")}
        data={entries}
        extraData={[members, paused, continuing, latestReply, pictures, now]}
        keyExtractor={(entry) => entry.id}
        getItemType={(entry) => entry.kind}
        // A message keeps what was opened in it, so a row is never reused for another one.
        maxItemsInRecyclePool={0}
        renderItem={({ item, index }) => (
          <View className="w-full max-w-2xl self-center px-4 pb-6">{draw(item, index)}</View>
        )}
        maintainVisibleContentPosition={{
          startRenderingFromBottom: true,
          autoscrollToBottomThreshold: 0.1,
          animateAutoScrollToBottom: false,
        }}
        onContentSizeChange={() => {
          if (following.current) toEnd(false);
        }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        ListHeaderComponent={
          hasEarlier ? (
            <View className="items-center py-4">
              <Button testID="group-earlier" onPress={onEarlier} busy={loadingEarlier}>
                {t(loadingEarlier ? "chat.loadingEarlier" : "chat.earlier")}
              </Button>
            </View>
          ) : null
        }
        ListFooterComponent={foot}
      />
    </Mentions.Provider>
  );
}
