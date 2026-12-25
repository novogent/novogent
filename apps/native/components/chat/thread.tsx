import {
  bySomeoneElse,
  entryOfRow,
  type FindHit,
  type Reader,
  readableText,
  type TimelineEntry,
} from "@novogent/core";
import { useTimeHeader } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { AlarmClock, Brain, SquareTerminal, Undo2, Users } from "lucide-react-native";
import {
  type ReactElement,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { AccessibilityInfo, View } from "react-native";

import { useBotRights } from "@/components/bot-page/rights";
import { DecisionMadeLine } from "@/components/company/decisions";
import { useShell } from "@/components/shell/shell-context";
import { go } from "@/lib/go";

import { HelpersBack } from "./helpers";
import { UserMessage } from "./message";
import { FailedLine, StoppedLine } from "./notes";
import { OfferAnswerLine } from "./offer-card";
import { RestoreLine } from "./restore";
import { RoutineResult } from "./routine-result";
import { ScanEndLine } from "./scan-card";
import { SecretAnswerLine } from "./secret-card";
import { BotSpeaker, usePeoplePictures, useReaderMark } from "./speaker";
import { SpokenOnly } from "./spoken";
import { BoardEvents, TeammateMessage } from "./teammate";
import { finishedReply, type TurnContext, TurnView } from "./turn";
import { useFollowEnd } from "./use-follow-end";

type User = Extract<TimelineEntry, { kind: "user" }>;
/** How long a message the reader was brought to stays marked. */
const MARKED_MS = 2500;

/** Who wrote a message, as a run of messages is told apart: the reader, or the other's id or name. */
function writerKey(entry: TimelineEntry | undefined, reader: Reader | null): string | null {
  if (entry?.kind !== "user") return null;
  if (!bySomeoneElse(entry.author, reader)) return "reader";
  return entry.author?.id ?? entry.author?.name ?? "someone";
}

/** What the Bot just learned; it opens the Bot's memory for an owner, who alone may read all of it. */
function LearnedLine({ botId, text }: { botId: string; text: string }) {
  const { t } = useTranslation();
  const opens = useBotRights(botId).may("owner");
  const words = (
    <>
      <Icon icon={Brain} size={14} />
      <Text size="footnote" tone="ink-2" numberOfLines={1} className="shrink">
        <Text size="footnote" tone="ink-2" strong>
          {t("chat.learned")}
        </Text>
        {` ${text}`}
      </Text>
    </>
  );
  const line = "min-h-11 max-w-full flex-row items-center gap-2 self-center rounded-full px-3";
  return opens ? (
    <Pressable
      testID="learned"
      accessibilityRole="link"
      onPress={() => go(`/bots/${botId}/memory`)}
      className={line}
    >
      {words}
    </Pressable>
  ) : (
    <View className={line}>{words}</View>
  );
}

/** Whether a Bot's reply in the run of replies that starts at `at` is still being written. */
function liveRun(entries: TimelineEntry[], at: number): boolean {
  for (let index = at; index < entries.length; index++) {
    const entry = entries[index];
    if (entry?.kind !== "turn") return false;
    if (entry.live) return true;
  }
  return false;
}

const WAKES = { helpers: Users, command: SquareTerminal, routine: AlarmClock } as const;

/** What woke the Bot between messages: its board, an answer it waited for, a helper, a command. */
function WakeLine({ entry }: { entry: Extract<TimelineEntry, { kind: "wake" }> }) {
  const { t } = useTranslation();
  const by = entry.by?.name;
  switch (entry.origin) {
    case "board":
      return <BoardEvents entry={entry} dimmed={false} />;
    case "secret":
      return entry.secret ? (
        <SecretAnswerLine answer={entry.secret} by={by} dimmed={false} />
      ) : null;
    case "scan":
      return entry.scan ? <ScanEndLine end={entry.scan} by={by} dimmed={false} /> : null;
    case "settings":
      return entry.offer ? <OfferAnswerLine answer={entry.offer} by={by} dimmed={false} /> : null;
    default:
      break;
  }
  if (entry.origin === "decision" && entry.decision)
    return <DecisionMadeLine decisionId={entry.decision} />;
  if (entry.origin === "helpers" && entry.helpers?.length)
    return <HelpersBack helpers={entry.helpers} />;
  const icon = entry.origin in WAKES ? WAKES[entry.origin as keyof typeof WAKES] : Undo2;
  return (
    <View className="flex-row items-center justify-center gap-2">
      <Icon icon={icon} size={14} tone="ink-2" />
      <Text size="footnote" tone="ink-2" numberOfLines={2} className="shrink">
        {entry.origin === "routine" && entry.routine
          ? t("chat.wake.routineNamed", { name: entry.routine })
          : t(`chat.wake.${entry.origin}`)}
      </Text>
    </View>
  );
}

export interface ThreadHandle {
  /** Goes to the newest message and follows it from there. */
  toEnd: (smooth?: boolean) => void;
  /** Follows the newest message without a move now. */
  stick: () => void;
  /** The entry at the middle of what the reader sees. */
  reading: () => string | null;
}

export interface ThreadProps {
  ref?: Ref<ThreadHandle>;
  entries: TimelineEntry[];
  ctx: TurnContext;
  /** The newest stored message of the person, the one that can be edited. */
  editableRow: number | null;
  /** The person reading: another person's message shows their name and cannot be edited. */
  reader: Reader | null;
  /** While a message is edited: entries after it dim, as the edit would drop them. */
  editingRow: number | null;
  onEdit: (entry: User) => void;
  onRetry: (pendingId: string) => void;
  onTakeBack: (pendingId: string) => void;
  /** Edits a queued message of the reader, or sends it into the reply now. */
  onQueued: (pendingId: string, change: "edit" | "now") => void;
  /** Older pages are above. */
  hasEarlier: boolean;
  loadingEarlier: boolean;
  onEarlier: () => void;
  /** Ids of the person's messages said on a call. */
  spoken?: Set<string>;
  /** The match of find in chat to show. */
  hit: FindHit | null;
  /** A stored message to bring into view, until `onReached`. */
  target: number | null;
  onReached: () => void;
  onAtEnd: (atEnd: boolean) => void;
  /** What stands under the newest message: helpers, what failed, what waits for an answer. */
  foot: ReactElement;
}

/**
 * The conversation, oldest first: time headers, the person's messages, teammates' messages, what
 * woke the Bot, routine results as cards (with the Bot's review inside), and the Bot's turns. A run
 * of one speaker's messages opens with their name and face, as in a group. It stays at its end
 * while the reader is there and keeps the reader's place while they read above it.
 */
export function Thread({
  ref,
  entries,
  ctx,
  editableRow,
  reader,
  editingRow,
  onEdit,
  onRetry,
  onTakeBack,
  onQueued,
  hasEarlier,
  loadingEarlier,
  onEarlier,
  spoken,
  hit,
  target,
  onReached,
  onAtEnd,
  foot,
}: ThreadProps) {
  const { t } = useTranslation();
  const { now } = useShell().roster;
  const header = useTimeHeader();
  const self = useReaderMark();
  const pictures = usePeoplePictures(
    entries.some((entry) => entry.kind === "user" && bySomeoneElse(entry.author, reader)),
  );
  const list = useRef<FlashListRef<TimelineEntry>>(null);
  const box = useRef<View>(null);
  const { atEnd, toEnd, stick, leave, scroll, frame } = useFollowEnd(list, box);
  const [marked, setMarked] = useState<string | null>(null);

  // A review of a routine's result is drawn inside the result's card.
  const rows = useMemo(
    () =>
      entries.filter((entry, index) => {
        const before = entries[index - 1];
        return !(entry.kind === "turn" && before?.kind === "routine" && before.reviewed);
      }),
    [entries],
  );
  const places = useMemo(
    () => new Map(entries.map((entry, index) => [entry.id, index])),
    [entries],
  );
  const editingAt =
    editingRow === null
      ? -1
      : entries.findIndex((entry) => entry.kind === "user" && entry.rowId === editingRow);
  const latest = entries.findLast(
    (entry): entry is Extract<TimelineEntry, { kind: "turn" }> =>
      entry.kind === "turn" && finishedReply(entry),
  );
  const latestReply = latest?.id;

  useImperativeHandle(
    ref,
    () => ({
      toEnd,
      stick,
      reading: () => {
        const shown = list.current?.computeVisibleIndices();
        if (!shown) return null;
        return rows[Math.round((shown.startIndex + shown.endIndex) / 2)]?.id ?? null;
      },
    }),
    [toEnd, stick, rows],
  );
  useEffect(() => onAtEnd(atEnd), [atEnd, onAtEnd]);

  const show = useCallback(
    (id: string) => {
      const at = rows.findIndex((entry) => entry.id === id);
      // A review is read inside the result it reviews, the entry before it.
      const holder = at === -1 ? entries[(places.get(id) ?? 0) - 1] : undefined;
      const index = holder ? rows.indexOf(holder) : at;
      if (index === -1) return;
      leave();
      void list.current?.scrollToIndex({ index, animated: false, viewPosition: 0.3 });
    },
    [rows, entries, places, leave],
  );
  // Moves only for a new match, not when a page or a reply arrives while it is shown.
  const shownHit = useRef<FindHit | null>(null);
  useEffect(() => {
    if (hit && shownHit.current !== hit) show(hit.entryId);
    shownHit.current = hit;
  }, [hit, show]);
  useEffect(() => {
    if (target === null) return;
    const at = entryOfRow(entries, target);
    const entry = entries[at];
    if (!entry) return;
    const drawn = rows.includes(entry) ? entry : entries[at - 1];
    if (!drawn) return;
    onReached();
    show(drawn.id);
    setMarked(drawn.id);
  }, [target, entries, rows, onReached, show]);
  useEffect(() => {
    if (marked === null) return;
    const timer = setTimeout(() => setMarked(null), MARKED_MS);
    return () => clearTimeout(timer);
  }, [marked]);

  // A screen reader hears each reply that ends while the chat is open, not those it opened with.
  const heard = useRef(latestReply);
  useEffect(() => {
    if (!latest || heard.current === latest.id) return;
    heard.current = latest.id;
    const said = latest.groups.flatMap((group) =>
      group.kind === "text" ? [readableText(group.text)] : [],
    );
    AccessibilityInfo.announceForAccessibility([ctx.botName, ...said].join(": "));
  }, [latest, ctx.botName]);

  const draw = (entry: TimelineEntry): ReactNode => {
    const index = places.get(entry.id) ?? 0;
    const before = entries[index - 1];
    switch (entry.kind) {
      case "time": {
        const { day, time } = header(entry.at, now);
        return (
          <Text size="caption" tone="ink-2" className="text-center">
            <Text size="caption" tone="ink-2" strong>
              {day}
            </Text>
            {` ${time}`}
          </Text>
        );
      }
      case "user": {
        const other = bySomeoneElse(entry.author, reader);
        const opens = writerKey(before, reader) !== writerKey(entry, reader);
        const name = other ? (entry.author?.name ?? "") : self.name || reader?.name || "";
        const picture = other
          ? (entry.author?.id && pictures.get(entry.author.id)) || null
          : self.picture;
        return (
          <UserMessage
            entry={entry}
            botId={ctx.botId}
            botName={ctx.botName}
            author={other ? name : t("chat.you")}
            {...(opens ? { writer: { name, picture } } : {})}
            other={other}
            editable={
              !other && !entry.pending && entry.rowId !== null && entry.rowId === editableRow
            }
            dimmed={false}
            onEdit={onEdit}
            onRetry={onRetry}
            onTakeBack={onTakeBack}
            onQueued={onQueued}
            spoken={spoken?.has(entry.id) ?? false}
          />
        );
      }
      case "teammate":
        return <TeammateMessage entry={entry} dimmed={false} />;
      case "wake":
        return <WakeLine entry={entry} />;
      case "routine": {
        const next = entries[index + 1];
        const review = entry.reviewed && next?.kind === "turn" ? next : undefined;
        return (
          <RoutineResult
            entry={entry}
            review={review}
            ctx={ctx}
            latest={review !== undefined && review.id === latestReply}
            dimmed={false}
          />
        );
      }
      case "learned":
        return <LearnedLine botId={ctx.botId} text={entry.text} />;
      case "stopped":
        return <StoppedLine />;
      case "failed":
        return <FailedLine name={ctx.botName} failure={entry.failure} />;
      case "restore":
        return <RestoreLine restore={entry.restore} />;
      case "compaction":
        return (
          <View className="flex-row items-center gap-3">
            <View className="h-px flex-1 bg-line" />
            <Text size="footnote" tone="ink-2" className="shrink text-center">
              {entry.count !== undefined
                ? t("chat.compactionCount", { count: entry.count })
                : t("chat.compaction")}
            </Text>
            <View className="h-px flex-1 bg-line" />
          </View>
        );
      case "turn":
        return (
          <View className="gap-3">
            {before?.kind === "turn" ? (
              <SpokenOnly>{ctx.botName}</SpokenOnly>
            ) : (
              <BotSpeaker
                botId={ctx.botId}
                hue={ctx.hue}
                name={ctx.botName}
                live={liveRun(entries, index)}
                at={entry.startedAt}
              />
            )}
            <TurnView turn={entry} ctx={ctx} latest={entry.id === latestReply} />
          </View>
        );
    }
  };

  return (
    <View className="flex-1" {...frame}>
      <FlashList
        ref={list}
        testID="chat-thread"
        accessibilityLabel={t("chat.messages")}
        data={rows}
        extraData={[entries, ctx, editableRow, editingAt, pictures, now, spoken, hit, marked]}
        keyExtractor={(entry) => entry.id}
        getItemType={(entry) => entry.kind}
        // A message keeps what was opened in it, so a row is never reused for another one.
        maxItemsInRecyclePool={0}
        renderItem={({ item }) => {
          const dimmed = editingAt !== -1 && (places.get(item.id) ?? 0) > editingAt;
          const next = hit ? entries[(places.get(item.id) ?? 0) + 1] : undefined;
          const found =
            marked === item.id ||
            hit?.entryId === item.id ||
            (next !== undefined &&
              item.kind === "routine" &&
              item.reviewed &&
              next.id === hit?.entryId);
          return (
            <View
              className={`w-full max-w-2xl self-center px-4 py-3 ${dimmed ? "opacity-40" : ""} ${
                found ? "rounded-2xl bg-highlight/25" : ""
              }`}
            >
              {draw(item)}
            </View>
          );
        }}
        // `useFollowEnd` alone keeps the end: the list's own way there (`autoscrollToBottomThreshold`)
        // pulls back a reader who starts to scroll up, at each redraw.
        maintainVisibleContentPosition={{ startRenderingFromBottom: true }}
        {...scroll}
        onStartReached={() => {
          if (hasEarlier && !loadingEarlier && !atEnd) onEarlier();
        }}
        onStartReachedThreshold={0.5}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        ListHeaderComponent={
          hasEarlier ? (
            <View className="items-center py-4">
              <Button testID="earlier" onPress={onEarlier} busy={loadingEarlier}>
                {t(loadingEarlier ? "chat.loadingEarlier" : "chat.earlier")}
              </Button>
            </View>
          ) : null
        }
        ListFooterComponent={foot}
      />
    </View>
  );
}

export type { TurnContext };
