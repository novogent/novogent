import { useTextScale } from "@novogent/ui-native/large-text";
import { cardStatusSchema } from "@novogent/api/schemas/board";
import type { BoardEvent } from "@novogent/api/schemas/chat";
import { messageClock, type TimelineEntry } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { ListTodo } from "lucide-react-native";
import { memo, useState } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { useAsker } from "@/components/for-you/ask-card";
import { go } from "@/lib/go";

import { Markdown } from "./markdown";

type Teammate = Extract<TimelineEntry, { kind: "teammate" }>;
type Wake = Extract<TimelineEntry, { kind: "wake" }>;

/** The height a teammate's taller message is folded to; it grows with the text size. */
const FOLDED = 208;

/**
 * A teammate's words, folded to the height of a few lines while they run past it, so one long
 * handover does not push the person's own conversation off the screen.
 */
function TeammateWords({ entry }: { entry: Teammate }) {
  const { t } = useTranslation();
  const most = FOLDED * useTextScale();
  const [height, setHeight] = useState(0);
  const [open, setOpen] = useState(false);
  const long = height > most;
  return (
    <View className="max-w-full self-start rounded-xl bg-accent-soft px-4 py-3">
      <View style={open ? undefined : { maxHeight: most }} className="overflow-hidden">
        {/* The inner column keeps its whole height while the outer one cuts it. */}
        <View
          onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
          className="shrink-0"
        >
          <Markdown text={entry.text} at={entry.at} />
        </View>
      </View>
      {long ? (
        <View className="-ms-3 mt-1 items-start">
          <Button
            testID="unfold-teammate"
            variant="quiet"
            size="sm"
            accessibilityState={{ expanded: open }}
            onPress={() => setOpen(!open)}
          >
            {open ? t("chat.teammate.showLess") : t("chat.teammate.showMore")}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

/** A teammate's message to this Bot: the sender's face and name, then its words. */
export const TeammateMessage = memo(function TeammateMessage({
  entry,
  dimmed,
}: {
  entry: Teammate;
  dimmed: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { name, hue } = useAsker(entry.bot, null);
  const said = `${t("chat.teammate.role")}${
    entry.at === null ? "" : ` · ${messageClock(entry.at, i18n.language)}`
  }`;
  return (
    <View testID={`teammate-${entry.bot}`} className={`gap-2 ${dimmed ? "opacity-40" : ""}`}>
      <View
        accessible
        accessibilityLabel={`${name}, ${said}`}
        className="flex-row items-center gap-2"
      >
        <BotFace botId={entry.bot} hue={hue} size={24} />
        <Text size="subhead" strong numberOfLines={1} className="shrink">
          {name}
        </Text>
        <Text size="caption" tone="ink-2">
          {said}
        </Text>
      </View>
      <TeammateWords entry={entry} />
    </View>
  );
});

/** Above a reply to a teammate: whom it answers, so team traffic reads apart from the person's. */
export function ReplyTo({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { name, hue } = useAsker(botId, null);
  return (
    <View testID="reply-to" accessible className="flex-row items-center gap-1.5">
      <BotFace botId={botId} hue={hue} size={18} />
      <Text size="caption" tone="ink-2" numberOfLines={1} className="shrink">
        {t("chat.teammate.to", { name })}
      </Text>
    </View>
  );
}

function BoardLine({ event }: { event: BoardEvent }) {
  const { t } = useTranslation();
  const bot = useAsker(event.bot ?? null, null);
  const name = event.bot ? bot.name : t("chat.board.someone");
  let sentence: string;
  if (event.kind === "moved") {
    const status = cardStatusSchema.safeParse(event.detail);
    const column = status.success ? t(`board.columns.${status.data}`) : (event.detail ?? "");
    sentence = event.bot
      ? t("chat.board.moved", { name, column })
      : t("chat.board.movedNobody", { column });
  } else {
    sentence = t(`chat.board.${event.kind}`, { name });
  }
  // A finished task names its title; a stuck or failed one says why.
  const note = event.kind === "moved" ? undefined : (event.title ?? event.detail);
  const words = note ? `${sentence} · ${note}` : sentence;
  return (
    <Pressable
      testID={`board-${event.kind}`}
      accessibilityLabel={words}
      onPress={() => go(`/board/${encodeURIComponent(event.card)}`)}
      className="min-h-11 max-w-full flex-row items-center justify-center gap-2 self-center rounded-full px-3 py-1"
    >
      {event.bot ? (
        <BotFace botId={event.bot} hue={bot.hue} size={18} />
      ) : (
        <Icon icon={ListTodo} size={14} tone="ink-2" />
      )}
      <Text size="footnote" tone="ink-2" numberOfLines={3} className="shrink">
        {words}
      </Text>
    </Pressable>
  );
}

/** What the board told the Bot about its tasks: one quiet line a task, each opening the task. */
export function BoardEvents({ entry, dimmed }: { entry: Wake; dimmed: boolean }) {
  return (
    <View testID="wake-board" className={dimmed ? "opacity-40" : ""}>
      {(entry.board ?? []).map((event, index) => (
        <BoardLine key={`${event.card}-${index}`} event={event} />
      ))}
    </View>
  );
}
