import type { WaitingCard } from "@novogent/core";
import {
  useRespond,
  useWaitingEntries,
  type OnAskAnswered,
  type WaitingEntry,
} from "@novogent/core/queries";
import { hueForBot } from "@novogent/tokens";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "@novogent/i18n";
import { ArrowRight, ChevronRight } from "lucide-react";

import { BotFace } from "@/components/bot-face";
import { AnsweredAsk, AskCard } from "@/components/chat/ask-card";
import { useAsker } from "@/components/for-you/ask-card";
import { useShell } from "@/components/shell/shell-context";

import { NeedTag, type Density } from "./row";
import { useRosterWords } from "./words";

export { useWaitingEntries };

/**
 * One Bot that waits on the person in its chat. Roomy (For you, the Hub), it is the chat's own ask
 * card, answered where it shows, and once answered it closes to a line with Undo (`entry.done`).
 * Compact, it is a row with the face, the name and what it needs, opening the chat.
 */
export function WaitingBotLink({
  entry,
  density,
  onAnswered,
}: {
  entry: WaitingEntry;
  density: Density;
  onAnswered?: OnAskAnswered;
}) {
  const words = useRosterWords();
  const { card } = entry;
  if (density === "compact")
    return (
      <Link
        to="/bots/$botId"
        params={{ botId: card.bot.id }}
        className="pressable flex items-center gap-2.5 rounded-2xl bg-elevated p-2.5 text-start shadow-card transition-colors duration-150 hover:bg-elevated-hover"
      >
        <BotFace botId={card.bot.id} hue={hueForBot(card.bot)} size={28} state="waiting" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-footnote font-semibold">{card.bot.name}</span>
          <span className="line-clamp-2 text-caption break-words text-ink-2">
            {words.need(card.need)}
          </span>
        </span>
        <ChevronRight aria-hidden className="size-4 flex-none text-ink-3" />
      </Link>
    );
  return <WaitingAsk entry={entry} onAnswered={onAnswered} />;
}

function WaitingAsk({ entry, onAnswered }: { entry: WaitingEntry; onAnswered?: OnAskAnswered }) {
  const { card } = entry;
  const { asker, respond, answered } = useWaitingAsk(entry, onAnswered);
  if (answered) return answered;
  return (
    <div data-waiting={card.bot.id}>
      <AskCard
        ask={card.ask}
        botId={card.bot.id}
        hue={asker.hue}
        botName={card.bot.name}
        meta={asker.meta}
        topic={null}
        onRespond={respond}
      />
    </div>
  );
}

/**
 * A waiting ask's parts for its card: who asked and when, how to answer it, and `answered`, the
 * card that takes its place once answered here (with Undo while the answer allows).
 */
export function useWaitingAsk(entry: WaitingEntry, onAnswered?: OnAskAnswered) {
  const { card, done } = entry;
  const { group } = card;
  const askedAt = useAskedAt(card.bot.id);
  const bot = useAsker(card.bot.id, group?.at ?? askedAt);
  const asker = group ? { ...bot, meta: [group.name, bot.meta].filter(Boolean).join(" · ") } : bot;
  const respond = useRespond(card, onAnswered);
  const answered = done ? (
    <AnsweredAsk
      ask={card.ask}
      receipt={done.receipt}
      answer={done.answer}
      botId={card.bot.id}
      hue={asker.hue}
      botName={card.bot.name}
      meta={asker.meta}
      className="animate-fade"
    />
  ) : null;
  return { asker, respond, answered };
}

/** When the Bot waiting on the person last changed in the roster, the time its ask reads. */
function useAskedAt(botId: string): number | null {
  const { roster } = useShell();
  return roster.rows.find((row) => row.id === botId)?.at ?? null;
}

/**
 * One Bot that waits on the person as a tile of the wide home: its face, its name and the lime tag
 * of what it waits for, two lines of the request, and Reply; it opens the chat, or the group it
 * asks in, which it then names.
 */
export function WaitingTile({ card }: { card: WaitingCard }) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const { group } = card;
  const look = {
    "data-waiting-tile": card.bot.id,
    className:
      "pressable flex min-w-0 flex-col gap-2.5 rounded-2xl bg-elevated p-3.5 transition-colors duration-150 hover:bg-elevated-hover",
  };
  const inside = (
    <>
      <span className="flex min-w-0 items-center gap-2">
        <BotFace botId={card.bot.id} hue={hueForBot(card.bot)} size={28} state="waiting" />
        <span className="min-w-0 flex-1 truncate font-heading text-subhead leading-4.5 compact:text-body">
          {card.bot.name}
        </span>
        <NeedTag need={card.need} />
      </span>
      <span className="line-clamp-2 min-h-9 text-footnote leading-4.5 break-words">
        {group ? `${group.name} · ${words.need(card.need)}` : words.need(card.need)}
      </span>
      <span className="flex items-center gap-1 text-footnote text-ink-2">
        {t(group ? "roster.now.openGroup" : "roster.pane.reply")}
        <ArrowRight aria-hidden className="size-3.5" />
      </span>
    </>
  );
  return group ? (
    <Link to="/groups/$groupId" params={{ groupId: group.id }} {...look}>
      {inside}
    </Link>
  ) : (
    <Link to="/bots/$botId" params={{ botId: card.bot.id }} {...look}>
      {inside}
    </Link>
  );
}
