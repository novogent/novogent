import type { Bot } from "@novogent/api/schemas/bots";
import type { BlockedCard, HubBoard } from "@novogent/api/schemas/hub";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Textarea } from "@novogent/ui/components/field";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCw, Send } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { useRosterWords } from "@/components/roster/words";
import { client, orpc } from "@/utils/orpc";

// The Hub (ADR-024) reads and never stores: Hermes's board is read again every 15 s, wherever what
// waits for the person is counted.
const BOARD_REFRESH_MS = 15_000;

/** The cards waiting on a person and the cards Bots work on now, from Hermes's board. */
export function useHubBoard() {
  return useQuery({
    ...orpc.hub.board.queryOptions(),
    refetchInterval: BOARD_REFRESH_MS,
    meta: { ownErrorState: true },
  });
}

/** Who blocked a card, what it needs and since when, as one line. */
export function useBlockedLine() {
  const { t } = useTranslation();
  const words = useRosterWords();
  return (
    card: Pick<BlockedCard, "botId" | "kind" | "since">,
    bot: Pick<Bot, "name"> | undefined,
  ) =>
    [
      bot?.name ?? card.botId ?? t("company.hub.card.nobody"),
      t(`company.hub.card.kind.${card.kind}`),
      card.since === null ? null : words.time(card.since, Date.now()),
    ]
      .filter(Boolean)
      .join(" · ");
}

/**
 * Answers a card a Bot blocked on a person: the answer goes on the card as a comment in the
 * person's name and the card goes back to its Bot. A card that moved on meanwhile leaves the lists.
 */
export function useAnswerCard(cardId: string, bot: Pick<Bot, "name"> | undefined) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const drop = () => {
    queryClient.setQueryData(orpc.hub.board.queryKey(), (old: HubBoard | undefined) =>
      old ? { ...old, blocked: old.blocked.filter((each) => each.id !== cardId) } : old,
    );
    void queryClient.invalidateQueries({ queryKey: orpc.hub.board.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.board.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.goals.state.key() });
  };
  return useMutation({
    mutationFn: (text: string) => client.hub.answerCard({ id: cardId, text }),
    onSuccess: () => {
      drop();
      toast.success(
        bot ? t("board.card.answered", { bot: bot.name }) : t("board.card.answeredNobody"),
      );
    },
    onError: (error) => {
      if (error instanceof ORPCError && error.code === "CARD_WITHDRAWN") {
        // The card and the typed answer stay: somebody who may give the Bot work can take it on.
        toast(t("board.card.answerWithdrawn"));
      } else if (
        error instanceof ORPCError &&
        (error.code === "CARD_MOVED" || error.code === "NOT_FOUND")
      ) {
        drop();
        toast(t("board.card.answerMoved"));
      } else toast.error(t("board.card.answerFailed"));
    },
  });
}

/** What a blocked card needs in its Bot's words, and the field and button that answer it. */
export function CardAnswer({
  card,
  bot,
}: {
  card: BlockedCard;
  bot: Pick<Bot, "name"> | undefined;
}) {
  const { t } = useTranslation();
  const fieldId = useId();
  const [text, setText] = useState("");
  const answer = useAnswerCard(card.id, bot);
  const value = text.trim();
  const failed = card.kind === "failed";
  const ready = failed || value !== "";
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (ready && !answer.isPending) answer.mutate(value);
  };
  return (
    <form onSubmit={onSubmit}>
      {card.reason ? (
        <blockquote className="mt-3 rounded-lg bg-fill-2 px-3 py-2 text-subhead text-pretty break-words whitespace-pre-wrap select-text">
          {card.reason}
        </blockquote>
      ) : null}
      <label htmlFor={fieldId} className="sr-only">
        {t("company.hub.card.answerLabel", { title: card.title })}
      </label>
      <div className="mt-3 flex items-end gap-2">
        <Textarea
          id={fieldId}
          name="card-answer"
          rows={2}
          maxLength={2000}
          value={text}
          placeholder={t(
            failed ? "company.hub.card.notePlaceholder" : "company.hub.card.placeholder",
          )}
          onChange={(event) => setText(event.target.value)}
          className="min-h-12 flex-1 bg-bg py-2.5"
        />
        <Button
          type="submit"
          variant="primary"
          data-action="answer-card"
          disabled={!ready}
          busy={answer.isPending}
          icon={
            failed ? <RotateCw aria-hidden strokeWidth={2} /> : <Send aria-hidden strokeWidth={2} />
          }
        >
          {t(failed ? "company.hub.card.retry" : "company.hub.card.send")}
        </Button>
      </div>
    </form>
  );
}
