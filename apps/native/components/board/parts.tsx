import type { BoardCard, CardStatus } from "@novogent/api/schemas/board";
import type { Bot } from "@novogent/api/schemas/bots";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import {
  Check,
  ChevronsDown,
  ChevronsUp,
  Infinity as GoalIcon,
  MessageSquare,
} from "lucide-react-native";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";

/**
 * Where a card stands, as a mark before its column's name: a check once done, a filled dot while a
 * Bot works on it or it waits for a person, and a ring in every other column.
 */
export function StatusMark({ status }: { status: CardStatus }) {
  if (status === "done") return <Icon icon={Check} size={14} tone="success" />;
  return (
    <View
      className={`size-2 rounded-full border-[1.5px] ${
        status === "running"
          ? "border-success bg-success"
          : status === "blocked"
            ? "border-warning bg-warning"
            : "border-ink-3"
      }`}
    />
  );
}

/** Where a card stands as a chip, its mark before its column's name. */
export function StatusChip({
  status,
  surface = "card",
}: {
  status: CardStatus;
  surface?: "card" | "ground";
}) {
  const { t } = useTranslation();
  return (
    <View
      testID={`status-${status}`}
      className={`min-h-6 flex-row items-center gap-1.5 rounded-full px-2.5 py-0.5 ${
        surface === "ground" ? "bg-elevated" : "bg-fill-1"
      }`}
    >
      <StatusMark status={status} />
      <Text size="caption" strong>
        {t(`board.columns.${status}`)}
      </Text>
    </View>
  );
}

/** How many of a card's parts are done, as a thin bar; the words beside it say the same. */
export function PartsBar({ done, total }: { done: number; total: number }) {
  const share = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <View className="h-1 min-w-10 flex-1 overflow-hidden rounded-full bg-line">
      <View className="h-full rounded-full bg-ink" style={{ width: `${share}%` }} />
    </View>
  );
}

/** The face of the Bot a card is on, or an empty disc for a card on nobody or an unknown Bot. */
export function CardFace({
  bot,
  size,
  status,
}: {
  bot: Bot | undefined;
  size: 24 | 28;
  status?: CardStatus;
}) {
  if (!bot)
    return <View className={`rounded-full bg-fill-2 ${size === 24 ? "size-6" : "size-7"}`} />;
  return (
    <BotFace
      botId={bot.id}
      hue={hueForBot(bot)}
      size={size}
      state={status === "running" ? "working" : status === "blocked" ? "waiting" : "idle"}
    />
  );
}

/** "Keeps going until done", for a card its Bot works on turn after turn. */
export function GoalNote() {
  const { t } = useTranslation();
  return (
    <View className="shrink flex-row items-center gap-1">
      <Icon icon={GoalIcon} size={14} tone="ink-3" />
      <Text size="caption" tone="ink-2" className="shrink">
        {t("board.goalMode")}
      </Text>
    </View>
  );
}

/** A card's priority where it is not the usual one, as a mark read out in words. */
export function PriorityMark({ card }: { card: Pick<BoardCard, "priority"> }) {
  const { t } = useTranslation();
  if (card.priority === "normal") return null;
  const high = card.priority === "high";
  return (
    <View
      accessible
      testID={`priority-${card.priority}`}
      accessibilityLabel={t(high ? "board.priority.highOnCard" : "board.priority.lowOnCard")}
    >
      <Icon icon={high ? ChevronsUp : ChevronsDown} size={16} tone={high ? "ink" : "ink-3"} />
    </View>
  );
}

/** A card's comment count beside a bubble, read out in words. */
export function CommentCount({ count }: { count: number }) {
  const { t } = useTranslation();
  return (
    <View
      accessible
      accessibilityLabel={t("board.comments", { count })}
      className="flex-row items-center gap-1"
    >
      <Icon icon={MessageSquare} size={14} tone="ink-3" />
      <Text size="caption" tone="ink-2" className="tabular-nums">
        {count}
      </Text>
    </View>
  );
}
