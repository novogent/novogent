import type { Bot } from "@novogent/api/schemas/bots";
import type { BoardCard, CardStatus } from "@novogent/api/schemas/board";
import { dateFormat, dayKey, relativeTime } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { cn } from "@novogent/ui/lib/utils";
import { ChevronsDown, ChevronsUp, Check, Infinity as GoalIcon, MessageSquare } from "lucide-react";
import { useMemo } from "react";

import { BotFace } from "@/components/bot-face";
import { useRosterWords } from "@/components/roster/words";

const TODAY: ReadonlySet<string> = new Set(["now", "minutes", "hours"]);

/**
 * When something on the board happened, as the boards write it: the clock for today, otherwise the
 * day (`day`) or the day and the clock (`stamp`, for comments and history); `card` is the moment a
 * card shows: when it finished, when its current attempt started, or when it was opened.
 */
export function useWhen() {
  const { t, i18n } = useTranslation();
  const words = useRosterWords();
  const language = i18n.language;
  return useMemo(() => {
    const clock = dateFormat(language, { hour: "2-digit", minute: "2-digit" });
    const today = (at: number, now: number) => TODAY.has(relativeTime(at, now).unit);
    const day = (at: number) => {
      const now = Date.now();
      return today(at, now) ? clock.format(at) : words.time(at, now);
    };
    const stamp = (at: number) => {
      const now = Date.now();
      return today(at, now)
        ? clock.format(at)
        : t("board.dayAt", { day: words.time(at, now), time: clock.format(at) });
    };
    // A weekday leads the Turkish line in lower case ("salı açıldı"); a line starts with a capital.
    const capital = (line: string) => line.charAt(0).toLocaleUpperCase(language) + line.slice(1);
    const coming = dateFormat(language, {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    /** A moment still to come: the clock for later today, the day with it otherwise. */
    const ahead = (at: number) => (dayKey(at) === dayKey(Date.now()) ? clock : coming).format(at);
    const card = (card: BoardCard): string | null => {
      if (card.status === "scheduled" && card.until)
        return capital(t("board.comesBackAt", { time: ahead(card.until) }));
      if (card.status === "done" && card.completedAt)
        return capital(t("board.finishedAt", { time: day(card.completedAt) }));
      if (card.status === "running" && card.startedAt)
        return capital(t("board.startedAt", { time: day(card.startedAt) }));
      return card.createdAt ? capital(t("board.openedAt", { time: day(card.createdAt) })) : null;
    };
    return { day, stamp, ahead, card };
  }, [language, t, words]);
}

/**
 * Where a card stands, as a mark before its column's name: a check once done, a filled dot while a
 * Bot works on it (`success`) or it waits for a person (`warning`, breathing with `pulse`), and a
 * ring in every other column.
 */
export function StatusMark({
  status,
  size = "md",
  pulse = false,
}: {
  status: CardStatus;
  size?: "sm" | "md";
  pulse?: boolean;
}) {
  if (status === "done")
    return (
      <Check
        aria-hidden
        strokeWidth={2.6}
        className={cn("shrink-0 text-success", size === "sm" ? "size-3.25" : "size-3.5")}
      />
    );
  return (
    <span
      aria-hidden
      className={cn(
        "shrink-0 rounded-full border-[1.5px]",
        size === "sm" ? "size-1.75" : "size-2",
        status === "running"
          ? "border-success bg-success"
          : status === "blocked"
            ? "border-warning bg-warning"
            : "border-ink-3",
        pulse && status === "blocked" && "animate-pulse",
      )}
    />
  );
}

/**
 * Where a card stands as a chip, its mark before its column's name, which shimmers while a Bot works
 * on the card; `data-status` names the column for tests. The caller sets its size and ground.
 */
export function StatusChip({ status, className }: { status: CardStatus; className: string }) {
  const { t } = useTranslation();
  return (
    <span
      data-status={status}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full font-medium",
        className,
      )}
    >
      <StatusMark status={status} size="sm" />
      <span className={status === "running" ? "text-shimmer" : undefined}>
        {t(`board.columns.${status}`)}
      </span>
    </span>
  );
}

/** How many of a card's parts are done, as a thin bar; the words beside it say the same. */
export function PartsBar({ done, total }: { done: number; total: number }) {
  const share = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <span aria-hidden className="block h-1 min-w-10 flex-1 overflow-hidden rounded-full bg-line">
      <span className="block h-full rounded-full bg-ink" style={{ width: `${share}%` }} />
    </span>
  );
}

const FACE_SIZE = { 22: "size-5.5", 24: "size-6", 28: "size-7" } as const;

/** The face of the Bot a card is on, or an empty disc for a card on nobody or an unknown Bot. */
export function CardFace({
  bot,
  size,
  status,
}: {
  bot: Bot | undefined;
  size: keyof typeof FACE_SIZE;
  status?: CardStatus;
}) {
  if (!bot)
    return <span aria-hidden className={cn("shrink-0 rounded-full bg-fill-2", FACE_SIZE[size])} />;
  return (
    <span className="flex shrink-0">
      <BotFace
        botId={bot.id}
        hue={hueForBot(bot)}
        size={size}
        state={status === "running" ? "working" : status === "blocked" ? "waiting" : "idle"}
      />
    </span>
  );
}

/** "Keeps going until done", for a card its Bot works on turn after turn; `big` is the phone's. */
export function GoalNote({ big = false, className }: { big?: boolean; className?: string }) {
  const { t } = useTranslation();
  return (
    <span className={cn("flex min-w-0 items-center gap-1", className)}>
      <GoalIcon
        aria-hidden
        className={cn("shrink-0", big ? "size-3.75" : "size-3.5")}
        strokeWidth={2}
      />
      <span className="truncate">{t("board.goalMode")}</span>
    </span>
  );
}

/** A card's priority where it is not the usual one, as a mark read out in words; `big` is the phone's. */
export function PriorityMark({ card, big = false }: { card: BoardCard; big?: boolean }) {
  const { t } = useTranslation();
  if (card.priority === "normal") return null;
  const high = card.priority === "high";
  const Icon = high ? ChevronsUp : ChevronsDown;
  const label = t(high ? "board.priority.highOnCard" : "board.priority.lowOnCard");
  return (
    <span data-priority={card.priority} title={label} className="flex shrink-0 items-center">
      <Icon
        aria-hidden
        className={cn(big ? "size-4" : "size-3.75", high && "text-ink")}
        strokeWidth={2.2}
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** A card's comment count beside a bubble, read out in words; `big` is the phone's. */
export function CommentCount({ count, big = false }: { count: number; big?: boolean }) {
  const { t } = useTranslation();
  return (
    <span className="flex shrink-0 items-center gap-1 tabular-nums">
      <MessageSquare aria-hidden className={big ? "size-3.75" : "size-3.5"} strokeWidth={2} />
      <span aria-hidden>{count}</span>
      <span className="sr-only">{t("board.comments", { count })}</span>
    </span>
  );
}
