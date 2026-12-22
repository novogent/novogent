import type { AskAnswer } from "@novogent/api/schemas/chat";
import type { Receipt, WaitingCard } from "@novogent/core";
import { hueForBot } from "@novogent/tokens";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "@novogent/i18n";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, ChevronRight } from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import { BotFace } from "@/components/bot-face";
import { AnsweredAsk, AskCard } from "@/components/chat/ask-card";
import { useAsker } from "@/components/for-you/ask-card";
import { useShell } from "@/components/shell/shell-context";
import { client, orpc } from "@/utils/orpc";

import { NeedTag, type Density } from "./row";
import { useRosterWords } from "./words";

/** An ask answered on this screen: its card stays, closed, with Undo while the answer allows. */
interface AnsweredHere {
  card: WaitingCard;
  receipt: Receipt;
  answer: string | undefined;
  /** Where the card stood when it was answered, so it closes in its place. */
  index: number;
}

/** A Bot waiting on the person, or one this screen just answered. */
export interface WaitingEntry {
  card: WaitingCard;
  done: AnsweredHere | null;
}

/**
 * The waiting cards with the ones answered here kept in their places: the roster drops an ask the
 * moment it is answered, and the drawn card closes where it was instead of leaving.
 */
export function useWaitingEntries(waiting: WaitingCard[]) {
  const [done, setDone] = useState<Record<string, AnsweredHere>>({});
  const entries = useMemo(() => {
    const list: WaitingEntry[] = waiting
      .filter((card) => !done[card.ask.id])
      .map((card) => ({ card, done: null }));
    const closed = Object.values(done).sort((a, b) => a.index - b.index);
    for (const each of closed)
      list.splice(Math.min(each.index, list.length), 0, { card: each.card, done: each });
    return list;
  }, [waiting, done]);
  const answered = useCallback(
    (card: WaitingCard, receipt: Receipt, answer: string | undefined) =>
      setDone((all) => ({
        ...all,
        [card.ask.id]: {
          card,
          receipt,
          answer,
          index: waiting.findIndex((each) => each.ask.id === card.ask.id),
        },
      })),
    [waiting],
  );
  return { entries, answered };
}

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
  onAnswered?: (card: WaitingCard, receipt: Receipt, answer: string | undefined) => void;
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

function WaitingAsk({
  entry,
  onAnswered,
}: {
  entry: WaitingEntry;
  onAnswered?: (card: WaitingCard, receipt: Receipt, answer: string | undefined) => void;
}) {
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
        onRespond={respond}
      />
    </div>
  );
}

/**
 * A waiting ask's parts for its card: who asked and when, how to answer it, and `answered`, the
 * card that takes its place once answered here (with Undo while the answer allows).
 */
export function useWaitingAsk(
  entry: WaitingEntry,
  onAnswered?: (card: WaitingCard, receipt: Receipt, answer: string | undefined) => void,
) {
  const { card, done } = entry;
  const asker = useAsker(card.bot.id, useAskedAt(card.bot.id));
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
 * Sends the person's answer to a waiting ask, refreshes today's answers, and reports an answer
 * the Bot took to `onAnswered` with its kept record, for the card to close where it stands.
 */
function useRespond(
  card: WaitingCard,
  onAnswered?: (card: WaitingCard, receipt: Receipt, answer: string | undefined) => void,
) {
  const queryClient = useQueryClient();
  return async (answer: AskAnswer, receipt: Receipt) => {
    const kept = await client.bots.respond({ botId: card.bot.id, askId: card.ask.id, answer });
    void queryClient.invalidateQueries({ queryKey: orpc.bots.answers.key() });
    if (kept.answered) onAnswered?.(card, receipt, kept.answer ?? undefined);
  };
}

/**
 * One Bot that waits on the person as a tile of the wide home: its face, its name and the lime tag
 * of what it waits for, two lines of the request, and Reply; it opens the chat.
 */
export function WaitingTile({ card }: { card: WaitingCard }) {
  const { t } = useTranslation();
  const words = useRosterWords();
  return (
    <Link
      to="/bots/$botId"
      params={{ botId: card.bot.id }}
      data-waiting-tile={card.bot.id}
      className="pressable flex min-w-0 flex-col gap-2.5 rounded-2xl bg-elevated p-3.5 transition-colors duration-150 hover:bg-elevated-hover"
    >
      <span className="flex min-w-0 items-center gap-2">
        <BotFace botId={card.bot.id} hue={hueForBot(card.bot)} size={28} state="waiting" />
        <span className="min-w-0 flex-1 truncate font-heading text-subhead leading-4.5 compact:text-body">
          {card.bot.name}
        </span>
        <NeedTag need={card.need} />
      </span>
      <span className="line-clamp-2 min-h-9 text-footnote leading-4.5 break-words">
        {words.need(card.need)}
      </span>
      <span className="flex items-center gap-1 text-footnote text-ink-2">
        {t("roster.pane.reply")}
        <ArrowRight aria-hidden className="size-3.5" />
      </span>
    </Link>
  );
}
